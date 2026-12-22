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

describe("API integration: workspace reports respect project access", () => {
  beforeEach(resetTestDatabase);

  it("hides projects a `selected` member cannot open from every workspace report", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const a = await createProjectFixture({
      workspaceId: owner.workspace.id,
      name: "Visible A",
    });
    const b = await createProjectFixture({
      workspaceId: owner.workspace.id,
      name: "Hidden B",
    });
    const [member] = await db
      .insert(schema.userTable)
      .values({
        id: `user-${randomUUID()}`,
        email: `${randomUUID()}@example.com`,
        emailVerified: true,
        name: "Selected member",
      })
      .returning();
    await db.insert(schema.workspaceUserTable).values({
      workspaceId: owner.workspace.id,
      userId: member.id,
      role: "member",
      joinedAt: new Date(),
    });
    await db.insert(schema.workspaceMemberAccessTable).values({
      workspaceId: owner.workspace.id,
      userId: member.id,
      projectAccess: "selected",
    });
    await db.insert(schema.workspaceMemberProjectTable).values({
      workspaceId: owner.workspace.id,
      userId: member.id,
      projectId: a.project.id,
    });

    const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const closed = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (const { project, columns } of [a, b]) {
      await db.insert(schema.taskTable).values([
        {
          projectId: project.id,
          title: `Open in ${project.name}`,
          number: 1,
          status: columns.todo.slug,
          columnId: columns.todo.id,
          priority: "medium",
          dueDate: soon,
          userId: owner.user.id,
          issueType: "requirement",
        },
        {
          projectId: project.id,
          title: `Done in ${project.name}`,
          number: 2,
          status: columns.done.slug,
          columnId: columns.done.id,
          priority: "medium",
          dueDate: closed,
          completedAt: closed,
          userId: owner.user.id,
        },
      ]);
    }

    mockAuthenticatedSession(member);
    const { app } = createApp();
    const ws = owner.workspace.id;
    const get = async (path: string) => {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      return JSON.stringify(await response.json());
    };

    const reports = {
      workload: await get(`/api/project-metrics/workspace/${ws}`),
      upcoming: await get(
        `/api/project-metrics/workspace/${ws}/upcoming-workload`,
      ),
      forecast: await get(`/api/project-metrics/workspace/${ws}/forecast`),
      recentlyClosed: await get(
        `/api/project-metrics/workspace/${ws}/recently-closed`,
      ),
      compliance: await get(
        `/api/project-metrics/workspace/${ws}/schedule-compliance`,
      ),
      requirements: await get(`/api/task/requirements?workspaceId=${ws}`),
    };
    for (const [name, body] of Object.entries(reports)) {
      expect(body, name).not.toContain("Hidden B");
    }
    expect(reports.workload).toContain("Visible A");
    expect(JSON.parse(reports.workload).totalOpenTasks).toBe(1);
    expect(JSON.parse(reports.forecast).team.upcoming).toBe(1);
    expect(JSON.parse(reports.compliance).totalMeasured).toBe(1);
  });
});
