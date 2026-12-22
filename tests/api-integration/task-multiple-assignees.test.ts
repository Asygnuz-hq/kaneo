import { randomUUID } from "node:crypto";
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
  return { call, project, task, user, teammate, workspace };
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

describe("multiple assignees in workload and My tasks", () => {
  it("counts a two-assignee task once per person and once in the totals", async () => {
    const { call, task, user, teammate, workspace, project } = await fixture();
    await db
      .update(schema.taskTable)
      .set({ dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) })
      .where(eq(schema.taskTable.id, task.id));
    for (const { id } of [user, teammate]) {
      await call("POST", `/task/assignee/${task.id}/${id}`);
    }

    // The panel keeps task.user_id on the first assignee.
    const [row] = await db
      .select({ userId: schema.taskTable.userId })
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, task.id));
    expect(row.userId).toBe(user.id);

    const workload = await (
      await call("GET", `/project-metrics/workspace/${workspace.id}`)
    ).json();
    expect(workload.totalOpenTasks).toBe(1);
    expect(
      workload.workload
        .map((w: { userId: string; openCount: number }) => [
          w.userId,
          w.openCount,
        ])
        .sort(),
    ).toEqual(
      [
        [user.id, 1],
        [teammate.id, 1],
      ].sort(),
    );

    const metrics = await (
      await call("GET", `/project-metrics/${project.id}`)
    ).json();
    expect(metrics.totalTasks).toBe(1);
    expect(metrics.workload).toHaveLength(2);

    const upcoming = await (
      await call(
        "GET",
        `/project-metrics/workspace/${workspace.id}/upcoming-workload`,
      )
    ).json();
    expect(
      upcoming.people.map((p: { userId: string }) => p.userId).sort(),
    ).toEqual([user.id, teammate.id].sort());

    const forecast = await (
      await call("GET", `/project-metrics/workspace/${workspace.id}/forecast`)
    ).json();
    expect(forecast.people).toHaveLength(2);

    // The teammate was never in task.user_id, yet it is in their My tasks.
    mockAuthenticatedSession(teammate);
    const { app } = createApp();
    const mine = await (
      await app.request(`/api/task/assigned?workspaceId=${workspace.id}`)
    ).json();
    expect(mine.total).toBe(1);
    expect(mine.tasks[0].id).toBe(task.id);
  });

  it("includes an assignee who only exists in task_assignee, and promotes the next primary on removal", async () => {
    const { call, task, user, teammate, workspace } = await fixture();
    // Data written before the sync: assignee row only, user_id stays null.
    await db
      .insert(schema.taskAssigneeTable)
      .values({ taskId: task.id, userId: teammate.id });
    const workload = await (
      await call("GET", `/project-metrics/workspace/${workspace.id}`)
    ).json();
    expect(
      workload.workload.find(
        (w: { userId: string }) => w.userId === teammate.id,
      )?.openCount,
    ).toBe(1);
    expect(
      workload.workload.find(
        (w: { userId: string | null }) => w.userId === null,
      ),
    ).toBeUndefined();

    await call("POST", `/task/assignee/${task.id}/${user.id}`);
    const [first] = await db
      .select({ userId: schema.taskTable.userId })
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, task.id));
    expect(first.userId).toBe(user.id);

    await call("DELETE", `/task/assignee/${task.id}/${user.id}`);
    const [after] = await db
      .select({ userId: schema.taskTable.userId })
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, task.id));
    expect(after.userId).toBe(teammate.id);
  });
});
