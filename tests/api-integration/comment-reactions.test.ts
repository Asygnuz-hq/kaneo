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

describe("comment reactions", () => {
  it("toggles a reaction and summarizes it in the activity list", async () => {
    const { user, workspace } = await createWorkspaceMember({ role: "owner" });
    const { project, columns } = await createProjectFixture({
      workspaceId: workspace.id,
    });
    const [task] = await db
      .insert(schema.taskTable)
      .values({
        projectId: project.id,
        title: "Discuss",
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

    const comment = await (
      await call("POST", "/activity/comment", {
        taskId: task.id,
        comment: "Looks good",
      })
    ).json();

    const on = await call("POST", "/activity/reaction", {
      activityId: comment.id,
      emoji: "👍",
    });
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual([
      { emoji: "👍", count: 1, reactedByMe: true },
    ]);

    const listed = await (await call("GET", `/activity/${task.id}`)).json();
    const found = listed.find((a: { id: string }) => a.id === comment.id);
    expect(found.reactions).toEqual([
      { emoji: "👍", count: 1, reactedByMe: true },
    ]);

    const off = await call("POST", "/activity/reaction", {
      activityId: comment.id,
      emoji: "👍",
    });
    expect(await off.json()).toEqual([]);
  });
});
