import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  generateOpaqueToken,
  hashToken,
} from "../../apps/api/src/client-auth/tokens";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { mockAnonymousSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

async function seedClient(email: string, projectIds: string[]) {
  const [account] = await db
    .insert(schema.clientAccountTable)
    .values({ email, name: email, passwordHash: "x" })
    .returning();
  const token = generateOpaqueToken();
  await db.insert(schema.clientSessionTable).values({
    clientAccountId: account.id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + 60_000),
  });
  for (const projectId of projectIds) {
    await db
      .insert(schema.clientProjectAccessTable)
      .values({ clientAccountId: account.id, projectId });
  }
  return `kaneo_client_session=${token}`;
}

const get = (cookie: string, path: string) =>
  createApp().app.request(`/api/client-portal/capacity${path}`, {
    headers: { cookie },
  });

async function setup() {
  const owner = await createWorkspaceMember({ role: "owner" });
  const { project, columns } = await createProjectFixture({
    workspaceId: owner.workspace.id,
  });
  const [account] = await db
    .insert(schema.capacityAccountTable)
    .values({
      workspaceId: owner.workspace.id,
      name: "Cuenta demo",
      hoursPerDay: 8,
      reservePct: 0,
      cycleStart: "2026-03-02",
      cycleEnd: "2026-03-13",
      visibleToClient: true,
      internalNotes: "SECRET-INTERNAL",
    })
    .returning();
  const [stream] = await db
    .insert(schema.capacityStreamTable)
    .values({
      accountId: account.id,
      projectId: project.id,
      name: "Frente A",
      kind: "project",
    })
    .returning();
  const [ana] = await db
    .insert(schema.userTable)
    .values({
      id: "user-ana",
      email: "ana-secreta@example.com",
      emailVerified: true,
      name: "Ana",
    })
    .returning();
  await db.insert(schema.capacityAccountMemberTable).values({
    accountId: account.id,
    userId: ana.id,
    roleLabel: "Dev",
    note: "SECRET-NOTE",
  });
  await db.insert(schema.capacityAllocationTable).values({
    streamId: stream.id,
    userId: ana.id,
    hoursPerDay: 4,
  });
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      projectId: project.id,
      title: "Trabajo",
      description: "",
      status: "to-do",
      columnId: columns.todo.id,
      number: 1,
      position: 1,
      estimatedHours: 10,
    })
    .returning();
  await db
    .insert(schema.taskAssigneeTable)
    .values({ taskId: task.id, userId: ana.id });
  const cookie = await seedClient("c@example.com", [project.id]);
  return { account, stream, project, columns, task, ana, cookie };
}

describe("API integration: client portal capacity", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    mockAnonymousSession();
  });

  it("lists and serves the live view without sensitive fields", async () => {
    const { account, stream, project, ana, cookie } = await setup();
    const list = await get(cookie, "");
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual([
      { id: account.id, name: "Cuenta demo", clientLabel: null },
    ]);

    const res = await get(cookie, `/${account.id}`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Ana");
    for (const secret of [
      "SECRET",
      "@example.com",
      "Rate",
      "rate",
      "actual",
      ana.id,
      project.id,
      stream.id,
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("is live: moving a task changes the next response", async () => {
    const { account, columns, task, cookie } = await setup();
    const before = await (await get(cookie, `/${account.id}`)).json();
    await db
      .update(schema.taskTable)
      .set({ columnId: columns.done.id })
      .where(eq(schema.taskTable.id, task.id));
    const after = await (await get(cookie, `/${account.id}`)).json();
    expect(after.streams[0].progressPct).not.toBe(
      before.streams[0].progressPct,
    );
  });

  it("exposes milestone tasks with title and date only", async () => {
    const { account, project, columns, cookie } = await setup();
    await db.insert(schema.taskTable).values({
      projectId: project.id,
      title: "Go live",
      description: "SECRET-DESC",
      status: "done",
      columnId: columns.done.id,
      number: 2,
      position: 2,
      isMilestone: true,
      dueDate: new Date("2026-03-10T00:00:00Z"),
    });
    const text = await (await get(cookie, `/${account.id}`)).text();
    expect(JSON.parse(text).milestones).toEqual([
      { stream: 0, title: "Go live", date: "2026-03-10" },
    ]);
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("Trabajo");
  });

  it("answers 404 when the account is not visible to the client", async () => {
    const { account, cookie } = await setup();
    await db
      .update(schema.capacityAccountTable)
      .set({ visibleToClient: false })
      .where(eq(schema.capacityAccountTable.id, account.id));
    expect((await get(cookie, `/${account.id}`)).status).toBe(404);
    expect(await (await get(cookie, "")).json()).toEqual([]);
  });

  it("answers 404 for an archived account", async () => {
    const { account, cookie } = await setup();
    await db
      .update(schema.capacityAccountTable)
      .set({ archivedAt: new Date() })
      .where(eq(schema.capacityAccountTable.id, account.id));
    expect((await get(cookie, `/${account.id}`)).status).toBe(404);
    expect(await (await get(cookie, "")).json()).toEqual([]);
  });

  it("answers 404 when the client has no access to any linked project", async () => {
    const { account, project } = await setup();
    const other = await createProjectFixture({
      workspaceId: project.workspaceId,
    });
    const stranger = await seedClient("s@example.com", [other.project.id]);
    expect((await get(stranger, `/${account.id}`)).status).toBe(404);
    expect(await (await get(stranger, "")).json()).toEqual([]);
    expect((await get(stranger, "/does-not-exist")).status).toBe(404);
  });
});
