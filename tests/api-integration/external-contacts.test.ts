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
      title: "Waiting on a vendor",
      number: 1,
      status: columns.todo.slug,
      columnId: columns.todo.id,
    })
    .returning();
  mockAuthenticatedSession(user);
  const { app } = createApp();
  const call = (method: string, path: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { call, workspace, project, task };
}

describe("external contacts", () => {
  it("assigns a contact without an account and lists it on the task", async () => {
    const { call, workspace, project, task } = await fixture();

    const created = await call("POST", "/external-contact", {
      workspaceId: workspace.id,
      name: "Proveedor SA",
    });
    expect(created.status).toBe(200);
    const contact = await created.json();

    const listed = await (
      await call("GET", `/external-contact/workspace/${workspace.id}`)
    ).json();
    expect(listed.map(({ id }: { id: string }) => id)).toEqual([contact.id]);

    expect(
      (await call("POST", `/task/external-assignee/${task.id}/${contact.id}`))
        .status,
    ).toBe(200);

    const detail = await (await call("GET", `/task/${task.id}`)).json();
    expect(detail.externalAssignees).toEqual([
      { id: contact.id, name: "Proveedor SA" },
    ]);
    const board = (
      await (await call("GET", `/task/tasks/${project.id}`)).json()
    ).data;
    const onBoard = board.columns
      .flatMap((column: { tasks: { id: string }[] }) => column.tasks)
      .find(({ id }: { id: string }) => id === task.id);
    expect(onBoard.externalAssignees).toHaveLength(1);

    expect(
      (await call("DELETE", `/task/external-assignee/${task.id}/${contact.id}`))
        .status,
    ).toBe(200);
    expect(
      (await (await call("GET", `/task/${task.id}`)).json()).externalAssignees,
    ).toEqual([]);
  });

  it("does not assign a contact from another workspace", async () => {
    const { call, task } = await fixture();
    const [otherWorkspace] = await db
      .insert(schema.workspaceTable)
      .values({
        id: "workspace-other",
        createdAt: new Date(),
        name: "Other",
        slug: "workspace-other",
      })
      .returning();
    const [foreign] = await db
      .insert(schema.externalContactTable)
      .values({ workspaceId: otherWorkspace.id, name: "Foreign" })
      .returning();

    const response = await call(
      "POST",
      `/task/external-assignee/${task.id}/${foreign.id}`,
    );
    expect(response.status).toBe(404);
  });
});
