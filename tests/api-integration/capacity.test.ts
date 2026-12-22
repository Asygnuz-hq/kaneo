import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

type App = ReturnType<typeof createApp>["app"];

const eqId = (
  id: string,
  column: Parameters<typeof eq>[0] = schema.taskTable.id,
) => eq(column, id);

const send = (app: App, method: string, path: string, body?: unknown) =>
  app.request(`/api/capacity${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body:
      body === undefined || method === "GET" ? undefined : JSON.stringify(body),
  });

async function addMember(
  workspaceId: string,
  role = "member",
  name = "Persona",
) {
  const id = `user-${crypto.randomUUID()}`;
  const [user] = await db
    .insert(schema.userTable)
    .values({ id, email: `${id}@example.com`, emailVerified: true, name })
    .returning();
  await db.insert(schema.workspaceUserTable).values({
    workspaceId,
    userId: id,
    role,
    joinedAt: new Date(),
  });
  return user;
}

async function setup() {
  const owner = await createWorkspaceMember({ role: "owner" });
  mockAuthenticatedSession(owner.user);
  const { app } = createApp();
  const ws = owner.workspace.id;
  const create = await send(app, "POST", `/workspace/${ws}/accounts`, {
    name: "Cuenta demo",
    hoursPerDay: 8,
    reservePct: 0,
    cycleStart: "2026-03-02",
    cycleEnd: "2026-03-13",
  });
  const account = await create.json();
  return { owner, app, ws, account, createStatus: create.status };
}

beforeEach(async () => {
  await resetTestDatabase();
});

describe("capacity accounts", () => {
  it("creates, lists, updates with the version and deletes an account", async () => {
    const { app, ws, account, createStatus } = await setup();
    expect(createStatus).toBe(201);
    expect(account).toMatchObject({ version: 1, visibleToClient: false });

    const list = await send(app, "GET", `/workspace/${ws}/accounts`);
    expect((await list.json()).map((a: { id: string }) => a.id)).toEqual([
      account.id,
    ]);

    const updated = await send(
      app,
      "PUT",
      `/workspace/${ws}/accounts/${account.id}`,
      {
        version: 1,
        name: "Renombrada",
        visibleToClient: true,
      },
    );
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      name: "Renombrada",
      visibleToClient: true,
      version: 2,
    });

    const removed = await send(
      app,
      "DELETE",
      `/workspace/${ws}/accounts/${account.id}`,
    );
    expect(removed.status).toBe(200);
    const gone = await send(
      app,
      "GET",
      `/workspace/${ws}/accounts/${account.id}`,
    );
    expect(gone.status).toBe(404);
  });

  it("archives an account out of the list and restores it", async () => {
    const { app, ws, account } = await setup();
    const path = `/workspace/${ws}/accounts/${account.id}`;
    const archived = await send(app, "PUT", path, {
      version: 1,
      archived: true,
    });
    expect((await archived.json()).archivedAt).not.toBeNull();
    const list = async () =>
      (await (await send(app, "GET", `/workspace/${ws}/accounts`)).json()).map(
        (a: { id: string }) => a.id,
      );
    expect(await list()).toEqual([]);
    await send(app, "PUT", path, { version: 2, archived: false });
    expect(await list()).toEqual([account.id]);
  });

  it("returns the holidays of the cycle with the live account", async () => {
    const { app, ws, account } = await setup();
    await send(app, "PUT", `/workspace/${ws}/accounts/${account.id}`, {
      version: 1,
      cycleStart: "2026-12-01",
      cycleEnd: "2026-12-31",
    });
    const live = await (
      await send(app, "GET", `/workspace/${ws}/accounts/${account.id}`)
    ).json();
    expect(live.calendarDays).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: "2026-12-08", factor: 0 }),
      ]),
    );
  });

  it("rejects a stale version with 409 on the account and on its parts", async () => {
    const { owner, app, ws, account } = await setup();
    const path = `/workspace/${ws}/accounts/${account.id}`;
    await send(app, "PUT", path, { version: 1, name: "Nueva" });

    const stale = await send(app, "PUT", path, { version: 1, name: "Pisada" });
    expect(stale.status).toBe(409);

    const staleMember = await send(
      app,
      "PUT",
      `${path}/members/${owner.user.id}`,
      { version: 1 },
    );
    expect(staleMember.status).toBe(409);
    const fresh = await send(app, "PUT", `${path}/members/${owner.user.id}`, {
      version: 2,
    });
    expect(fresh.status).toBe(200);
    expect((await fresh.json()).version).toBe(3);
  });

  it("denies members without manage_settings", async () => {
    const { owner, app, ws, account } = await setup();
    const member = await addMember(owner.workspace.id);
    mockAuthenticatedSession(member);
    for (const [method, path] of [
      ["GET", `/workspace/${ws}/accounts`],
      ["POST", `/workspace/${ws}/accounts`],
      ["GET", `/workspace/${ws}/accounts/${account.id}`],
      ["GET", `/workspace/${ws}/accounts/${account.id}/client-view`],
      ["PUT", `/workspace/${ws}/accounts/${account.id}`],
    ] as const) {
      const res = await send(app, method, path, { name: "x", version: 1 });
      expect(res.status, `${method} ${path}`).toBe(403);
    }
  });

  it("returns 404 across workspaces", async () => {
    const { ws, account, app } = await setup();
    // Outsider: not a member of the first workspace.
    const outsider = await createWorkspaceMember({ role: "owner" });
    mockAuthenticatedSession(outsider.user);
    const outside = await send(
      app,
      "GET",
      `/workspace/${ws}/accounts/${account.id}`,
    );
    expect(outside.status).toBe(404);

    // Own workspace, someone else's account id.
    const own = await send(
      app,
      "GET",
      `/workspace/${outsider.workspace.id}/accounts/${account.id}`,
    );
    expect(own.status).toBe(404);
    const ownUpdate = await send(
      app,
      "PUT",
      `/workspace/${outsider.workspace.id}/accounts/${account.id}`,
      { version: 1, name: "x" },
    );
    expect(ownUpdate.status).toBe(404);
  });
});

describe("streams, members and allocations", () => {
  async function withTeam() {
    const ctx = await setup();
    const path = `/workspace/${ctx.ws}/accounts/${ctx.account.id}`;
    const ana = await addMember(ctx.ws, "member", "Ana");
    const beto = await addMember(ctx.ws, "member", "Beto");
    for (const u of [ana, beto]) {
      const r = await send(ctx.app, "PUT", `${path}/members/${u.id}`, {
        dailyHours: 8,
      });
      expect(r.status).toBe(200);
    }
    const { project, columns } = await createProjectFixture({
      workspaceId: ctx.ws,
    });
    const stream = await (
      await send(ctx.app, "POST", `${path}/streams`, {
        name: "Proyecto X",
        kind: "project",
        projectId: project.id,
        businessUnits: ["Retail"],
      })
    ).json();
    return { ...ctx, path, ana, beto, project, columns, stream };
  }

  async function seedTask(
    projectId: string,
    columnId: string,
    assignees: string[],
  ) {
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        projectId,
        title: "Trabajo",
        description: "",
        status: "to-do",
        columnId,
        number: 1,
        position: 1,
        estimatedHours: 10,
      })
      .returning();
    for (const userId of assignees) {
      await db
        .insert(schema.taskAssigneeTable)
        .values({ taskId: task.id, userId });
    }
    return task;
  }

  it("enforces unique and positive allocations, and requires an account member", async () => {
    const { app, path, ana, stream, owner } = await withTeam();
    const alloc = `${path}/streams/${stream.id}/allocations/${ana.id}`;

    expect((await send(app, "PUT", alloc, { hoursPerDay: 2 })).status).toBe(
      200,
    );
    expect((await send(app, "PUT", alloc, { hoursPerDay: 3 })).status).toBe(
      200,
    );
    const rows = await db.select().from(schema.capacityAllocationTable);
    expect(rows).toHaveLength(1);
    expect(rows[0].hoursPerDay).toBe(3);

    expect((await send(app, "PUT", alloc, { hoursPerDay: 0 })).status).toBe(
      400,
    );
    await expect(
      db.insert(schema.capacityAllocationTable).values({
        streamId: stream.id,
        userId: ana.id,
        hoursPerDay: 1,
      }),
    ).rejects.toThrow();
    const other = await addMember(owner.workspace.id);
    await expect(
      db.insert(schema.capacityAllocationTable).values({
        streamId: stream.id,
        userId: other.id,
        hoursPerDay: 0,
      }),
    ).rejects.toThrow();
    const notInAccount = await send(
      app,
      "PUT",
      `${path}/streams/${stream.id}/allocations/${other.id}`,
      { hoursPerDay: 1 },
    );
    expect(notInAccount.status).toBe(400);

    expect((await send(app, "DELETE", alloc, {})).status).toBe(200);
    expect((await send(app, "DELETE", alloc, {})).status).toBe(404);
  });

  it("rejects a project linked twice and a project from another workspace", async () => {
    const { app, path, project, stream } = await withTeam();
    const dup = await send(app, "POST", `${path}/streams`, {
      name: "Otra",
      kind: "project",
      projectId: project.id,
    });
    expect(dup.status).toBe(409);
    const foreign = await createWorkspaceMember({ role: "owner" });
    const { project: foreignProject } = await createProjectFixture({
      workspaceId: foreign.workspace.id,
    });
    const res = await send(app, "PUT", `${path}/streams/${stream.id}`, {
      projectId: foreignProject.id,
    });
    expect(res.status).toBe(400);
  });

  it("removes a person's allocations when they leave the account", async () => {
    const { app, path, ana, stream } = await withTeam();
    await send(
      app,
      "PUT",
      `${path}/streams/${stream.id}/allocations/${ana.id}`,
      {
        hoursPerDay: 2,
      },
    );
    const res = await send(app, "DELETE", `${path}/members/${ana.id}`, {});
    expect(res.status).toBe(200);
    expect(await db.select().from(schema.capacityAllocationTable)).toHaveLength(
      0,
    );
  });

  it("calculates live: a 2-assignee task of 10 h is 5 h each, covered by the allocation", async () => {
    const { app, path, ana, beto, stream, project, columns } = await withTeam();
    for (const u of [ana, beto]) {
      await send(
        app,
        "PUT",
        `${path}/streams/${stream.id}/allocations/${u.id}`,
        {
          hoursPerDay: 1, // 10 working days -> 10 h of quota each
        },
      );
    }
    await seedTask(project.id, columns.todo.id, [ana.id, beto.id]);

    const res = await send(app, "GET", path);
    expect(res.status).toBe(200);
    const body = await res.json();
    const s = body.calculated.streams[0];
    expect(s).toMatchObject({ pendingH: 10, quotaH: 20, extraH: 0 });
    const person = body.calculated.people.find(
      (p: { userId: string }) => p.userId === ana.id,
    );
    expect(person.extraCycleH).toBe(0);
    expect(person.occupiedCycleH).toBe(10);
    expect(body.actualHours).toEqual([]);
  });

  it("only the excess over the allocation is extra, and finished tasks drop out", async () => {
    const { app, path, ana, beto, stream, project, columns } = await withTeam();
    for (const u of [ana, beto]) {
      await send(
        app,
        "PUT",
        `${path}/streams/${stream.id}/allocations/${u.id}`,
        {
          hoursPerDay: 0.2, // 2 h of quota each
        },
      );
    }
    const task = await seedTask(project.id, columns.todo.id, [ana.id, beto.id]);

    let body = await (await send(app, "GET", path)).json();
    const ana1 = body.calculated.people.find(
      (p: { userId: string }) => p.userId === ana.id,
    );
    expect(ana1.extraCycleH).toBeCloseTo(3);
    expect(body.calculated.streams[0].extraH).toBeCloseTo(6);

    await db
      .update(schema.taskTable)
      .set({ columnId: columns.done.id })
      .where(eqId(task.id));
    body = await (await send(app, "GET", path)).json();
    expect(body.calculated.streams[0].pendingH).toBe(0);
  });

  it("hides tasks of projects the caller cannot access", async () => {
    const { owner, app, path, ana, stream, project, columns } =
      await withTeam();
    await seedTask(project.id, columns.todo.id, [ana.id]);
    // Restricted manager: manage_settings but project access only by grant.
    const manager = await addMember(owner.workspace.id, "admin", "Admin");
    await db.insert(schema.workspaceMemberAccessTable).values({
      workspaceId: owner.workspace.id,
      userId: manager.id,
      projectAccess: "selected",
    });
    mockAuthenticatedSession(manager);
    const body = await (await send(app, "GET", path)).json();
    expect(body.calculated.streams[0].pendingH).toBe(0);
    expect(stream.id).toBe(body.streams[0].id);
  });

  it("board capacity: /n load, agreed hours, others aggregated and no names", async () => {
    const { app, ws, path, ana, beto, project, columns, stream } =
      await withTeam();
    await seedTask(project.id, columns.todo.id, [ana.id, beto.id]);
    await send(
      app,
      "PUT",
      `${path}/streams/${stream.id}/allocations/${ana.id}`,
      {
        hoursPerDay: 2,
      },
    );
    const other = await (
      await send(app, "POST", `/workspace/${ws}/accounts`, {
        name: "OTRA-CUENTA-SECRETA",
      })
    ).json();
    await send(
      app,
      "PUT",
      `/workspace/${ws}/accounts/${other.id}/members/${ana.id}`,
      {},
    );
    const otherStream = await (
      await send(app, "POST", `/workspace/${ws}/accounts/${other.id}/streams`, {
        name: "FRENTE-SECRETO",
        kind: "service",
      })
    ).json();
    await send(
      app,
      "PUT",
      `/workspace/${ws}/accounts/${other.id}/streams/${otherStream.id}/allocations/${ana.id}`,
      { hoursPerDay: 1 },
    );

    const res = await send(app, "GET", `/project/${project.id}?weeks=2`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const days = body.horizon.workingDays;
    expect(days).toBeGreaterThan(0);
    const anaRow = body.people.find(
      (p: { userId: string }) => p.userId === ana.id,
    );
    const betoRow = body.people.find(
      (p: { userId: string }) => p.userId === beto.id,
    );
    expect(anaRow).toMatchObject({
      pendingH: 5,
      assignedH: days * 2,
      otherH: days,
    });
    expect(betoRow).toMatchObject({ pendingH: 5, assignedH: 0, otherH: 0 });
    const text = JSON.stringify(body);
    expect(text).not.toContain("SECRETA");
    expect(text).not.toContain("SECRETO");
  });

  it("board capacity: a member without manage_settings only gets an aggregated other total", async () => {
    const { app, ws, path, ana, project, columns, stream } = await withTeam();
    await seedTask(project.id, columns.todo.id, [ana.id]);
    const other = await (
      await send(app, "POST", `/workspace/${ws}/accounts`, {
        name: "OTRA-CUENTA-SECRETA",
        clientLabel: "CLIENTE-SECRETO",
      })
    ).json();
    await send(
      app,
      "PUT",
      `/workspace/${ws}/accounts/${other.id}/members/${ana.id}`,
      {},
    );
    const otherStream = await (
      await send(app, "POST", `/workspace/${ws}/accounts/${other.id}/streams`, {
        name: "FRENTE-SECRETO",
        kind: "service",
        apps: "APP-SECRETA",
      })
    ).json();
    await send(
      app,
      "PUT",
      `/workspace/${ws}/accounts/${other.id}/streams/${otherStream.id}/allocations/${ana.id}`,
      { hoursPerDay: 1 },
    );
    await send(
      app,
      "PUT",
      `${path}/streams/${stream.id}/allocations/${ana.id}`,
      { hoursPerDay: 2 },
    );

    const plain = await addMember(ws, "member", "Miembro");
    mockAuthenticatedSession(plain);
    expect((await send(app, "GET", `${path}`)).status).toBe(403);
    const res = await send(app, "GET", `/project/${project.id}?weeks=2`);
    expect(res.status).toBe(200);
    const body = await res.json();
    const row = body.people.find(
      (p: { userId: string }) => p.userId === ana.id,
    );
    expect(row.otherH).toBe(body.horizon.workingDays);
    expect(Object.keys(row).sort()).toEqual([
      "assignedH",
      "name",
      "otherH",
      "pendingH",
      "userId",
    ]);
    const text = JSON.stringify(body);
    for (const secret of ["SECRET", "Cuenta demo"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("board capacity: unlinked project is reported, restricted members are denied", async () => {
    const { owner, app, ws, project } = await withTeam();
    const { project: lonely } = await createProjectFixture({ workspaceId: ws });
    const empty = await (
      await send(app, "GET", `/project/${lonely.id}`)
    ).json();
    expect(empty).toMatchObject({ linked: false, people: [] });

    const restricted = await addMember(ws, "member", "Restringido");
    await db.insert(schema.workspaceMemberAccessTable).values({
      workspaceId: owner.workspace.id,
      userId: restricted.id,
      projectAccess: "selected",
    });
    mockAuthenticatedSession(restricted);
    const denied = await send(app, "GET", `/project/${project.id}`);
    expect(denied.status).toBe(403);
  });

  it("previews the client view without sensitive fields", async () => {
    const { app, path, ana, stream, project, columns } = await withTeam();
    await db
      .update(schema.capacityAccountTable)
      .set({ internalNotes: "SECRET-INTERNAL" })
      .where(
        eqId(path.split("/").pop() as string, schema.capacityAccountTable.id),
      );
    await send(app, "PUT", `${path}/members/${ana.id}`, {
      note: "SECRET-NOTE",
    });
    await send(
      app,
      "PUT",
      `${path}/streams/${stream.id}/allocations/${ana.id}`,
      {
        hoursPerDay: 2,
      },
    );
    await seedTask(project.id, columns.todo.id, [ana.id]);
    const res = await send(app, "GET", `${path}/client-view`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Ana");
    for (const secret of [
      "SECRET",
      "@example.com",
      ana.id,
      project.id,
      stream.id,
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("task estimate", () => {
  it("lets a member with task:update set and clear the estimate", async () => {
    const { owner, app, ws } = await setup();
    const { project, columns } = await createProjectFixture({
      workspaceId: ws,
    });
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        projectId: project.id,
        title: "T",
        description: "",
        status: "to-do",
        columnId: columns.todo.id,
        number: 1,
        position: 1,
      })
      .returning();
    const member = await addMember(owner.workspace.id);
    mockAuthenticatedSession(member);
    const put = (body: unknown) =>
      app.request(`/api/task/estimated-hours/${task.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const ok = await put({ estimatedHours: 6.5 });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ id: task.id, estimatedHours: 6.5 });
    const read = async () => {
      const res = await app.request(`/api/task/${task.id}`);
      return (await res.json()).estimatedHours;
    };
    expect(await read()).toBe(6.5);
    const board = await app.request(`/api/task/tasks/${project.id}`);
    const boardBody = await board.json();
    const listed = boardBody.data.columns
      .flatMap((c: { tasks: { id: string }[] }) => c.tasks)
      .find((t: { id: string }) => t.id === task.id);
    expect(listed.estimatedHours).toBe(6.5);
    expect((await put({ estimatedHours: -1 })).status).toBe(400);
    expect((await put({ estimatedHours: null })).status).toBe(200);
    expect(await read()).toBeNull();
  });
});

describe("absences", () => {
  it("lets anyone register their own, but others need task:assign", async () => {
    const { owner, app, ws } = await setup();
    const member = await addMember(owner.workspace.id);
    const other = await addMember(owner.workspace.id);
    mockAuthenticatedSession(member);
    const own = await send(app, "POST", `/workspace/${ws}/absences`, {
      startDate: "2026-03-03",
      endDate: "2026-03-04",
    });
    expect(own.status).toBe(201);
    const entry = await own.json();
    expect(entry).toMatchObject({ userId: member.id, kind: "absence" });

    const forOther = await send(app, "POST", `/workspace/${ws}/absences`, {
      userId: other.id,
      startDate: "2026-03-03",
      endDate: "2026-03-04",
    });
    expect(forOther.status).toBe(403);
    const teamWide = await send(app, "POST", `/workspace/${ws}/absences`, {
      userId: null,
      kind: "holiday",
      startDate: "2026-03-05",
      endDate: "2026-03-05",
    });
    expect(teamWide.status).toBe(403);

    mockAuthenticatedSession(owner.user);
    const holiday = await send(app, "POST", `/workspace/${ws}/absences`, {
      userId: null,
      kind: "holiday",
      name: "Cierre",
      startDate: "2026-03-05",
      endDate: "2026-03-05",
    });
    expect(holiday.status).toBe(201);
    const bad = await send(app, "POST", `/workspace/${ws}/absences`, {
      startDate: "2026-03-05",
      endDate: "2026-03-01",
    });
    expect(bad.status).toBe(400);

    mockAuthenticatedSession(member);
    const list = await send(
      app,
      "GET",
      `/workspace/${ws}/absences?from=2026-03-01&to=2026-03-31`,
    );
    expect((await list.json()).length).toBe(2);
    const del = await send(
      app,
      "DELETE",
      `/workspace/${ws}/absences/${entry.id}`,
    );
    expect(del.status).toBe(200);
    const delOthers = await send(
      app,
      "DELETE",
      `/workspace/${ws}/absences/${(await holiday.json()).id}`,
    );
    expect(delOthers.status).toBe(403);
  });

  it("reduces the person's capacity in the account calculation", async () => {
    const { owner, app, ws, account } = await setup();
    const path = `/workspace/${ws}/accounts/${account.id}`;
    const ana = await addMember(owner.workspace.id, "member", "Ana");
    await send(app, "PUT", `${path}/members/${ana.id}`, { dailyHours: 8 });
    await send(app, "POST", `/workspace/${ws}/absences`, {
      userId: ana.id,
      startDate: "2026-03-02",
      endDate: "2026-03-06",
    });
    await send(app, "POST", `/workspace/${ws}/absences`, {
      userId: null,
      kind: "holiday",
      startDate: "2026-03-09",
      endDate: "2026-03-09",
    });
    const body = await (await send(app, "GET", path)).json();
    // 10 working days, minus 5 absent and 1 team holiday.
    expect(body.calculated.people[0].netCycleH).toBe(8 * 4);
  });
});
