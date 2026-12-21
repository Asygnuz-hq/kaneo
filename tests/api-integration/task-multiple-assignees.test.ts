import { randomUUID } from "node:crypto";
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
  const [task] = await db
    .insert(schema.taskTable)
    .values({
      projectId: project.id,
      title: "Shared work",
      number: 1,
      status: columns.todo.slug,
      columnId: columns.todo.id,
    })
    .returning();
  const [teammate] = await db
    .insert(schema.userTable)
    .values({
      id: `user-${randomUUID()}`,
      email: `${randomUUID()}@example.com`,
      emailVerified: true,
      name: "Teammate",
    })
    .returning();
  await db.insert(schema.workspaceUserTable).values({
    workspaceId: workspace.id,
    userId: teammate.id,
    role: "member",
    joinedAt: new Date(),
  });
  mockAuthenticatedSession(user);
  const { app } = createApp();
  const call = (method: string, path: string) =>
    app.request(`/api${path}`, { method });
  return { call, project, task, user, teammate };
}

describe("multiple assignees", () => {
  it("adds and removes assignees and lists them on the board", async () => {
    const { call, project, task, user, teammate } = await fixture();

    for (const { id } of [user, teammate]) {
      const added = await call("POST", `/task/assignee/${task.id}/${id}`);
      expect(added.status).toBe(200);
    }
    // Adding twice is idempotent.
    expect(
      (await call("POST", `/task/assignee/${task.id}/${teammate.id}`)).status,
    ).toBe(200);

    const board = (
      await (await call("GET", `/task/tasks/${project.id}`)).json()
    ).data;
    const boardTask = board.columns
      .flatMap((column: { tasks: { id: string }[] }) => column.tasks)
      .find(({ id }: { id: string }) => id === task.id);
    expect(
      boardTask.assignees.map(({ id }: { id: string }) => id).sort(),
    ).toEqual([user.id, teammate.id].sort());

    expect(
      (await call("DELETE", `/task/assignee/${task.id}/${teammate.id}`)).status,
    ).toBe(200);
    const detail = await (await call("GET", `/task/${task.id}`)).json();
    expect(detail.assignees.map(({ id }: { id: string }) => id)).toEqual([
      user.id,
    ]);
  });

  it("rejects a user outside the workspace", async () => {
    const { call, task } = await fixture();
    const [outsider] = await db
      .insert(schema.userTable)
      .values({
        id: `user-${randomUUID()}`,
        email: `${randomUUID()}@example.com`,
        emailVerified: true,
        name: "Outsider",
      })
      .returning();

    const response = await call(
      "POST",
      `/task/assignee/${task.id}/${outsider.id}`,
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
  });
});
