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

beforeEach(resetTestDatabase);

async function fixture() {
  const { user, workspace } = await createWorkspaceMember({ role: "owner" });
  const { project, columns } = await createProjectFixture({
    workspaceId: workspace.id,
  });
  mockAuthenticatedSession(user);
  const { app } = createApp();
  const call = (method: string, path: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { call, project, columns };
}

describe("issue type", () => {
  it("defaults to task, accepts epic and rejects unknown types", async () => {
    const { call, project, columns } = await fixture();
    const base = {
      title: "Typed",
      description: "",
      priority: "no-priority",
      status: columns.todo.slug,
    };

    const plain = await call("POST", `/task/${project.id}`, base);
    expect(plain.status).toBe(200);
    expect((await plain.json()).issueType).toBe("task");

    const epic = await call("POST", `/task/${project.id}`, {
      ...base,
      issueType: "epic",
    });
    expect(epic.status).toBe(200);
    expect((await epic.json()).issueType).toBe("epic");

    const invalid = await call("POST", `/task/${project.id}`, {
      ...base,
      issueType: "saga",
    });
    expect(invalid.status).toBe(400);
  });
});

describe("sprints", () => {
  it("starts one sprint at a time and returns unfinished tasks to the backlog on completion", async () => {
    const { call, project, columns } = await fixture();
    const created = await call("POST", "/sprint", {
      projectId: project.id,
      name: "Sprint 1",
    });
    expect(created.status).toBe(200);
    const sprint = await created.json();

    const [todo, done] = await db
      .insert(schema.taskTable)
      .values([
        {
          projectId: project.id,
          title: "Unfinished",
          number: 1,
          status: columns.todo.slug,
          columnId: columns.todo.id,
        },
        {
          projectId: project.id,
          title: "Finished",
          number: 2,
          status: columns.done.slug,
          columnId: columns.done.id,
        },
      ])
      .returning();

    for (const task of [todo, done]) {
      const assigned = await call("PUT", `/task/sprint/${task.id}`, {
        sprintId: sprint.id,
      });
      expect(assigned.status).toBe(200);
    }

    expect((await call("PUT", `/sprint/${sprint.id}/start`)).status).toBe(200);

    const second = await (
      await call("POST", "/sprint", { projectId: project.id, name: "Sprint 2" })
    ).json();
    expect((await call("PUT", `/sprint/${second.id}/start`)).status).toBe(400);

    const completed = await call("PUT", `/sprint/${sprint.id}/complete`);
    expect(completed.status).toBe(200);
    expect((await completed.json()).movedToBacklog).toBe(1);

    const read = (id: string) =>
      db.query.taskTable.findFirst({ where: eq(schema.taskTable.id, id) });
    expect((await read(todo.id))?.sprintId).toBeNull();
    expect((await read(done.id))?.sprintId).toBe(sprint.id);
  });
});
