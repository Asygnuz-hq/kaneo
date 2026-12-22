import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import db, { schema } from "../../apps/api/src/database";
import { mockAuthenticatedSession } from "./helpers/auth";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";
import { addWorkspaceMember } from "./helpers/project-access/add-workspace-member";
import { projectAccessApi } from "./helpers/project-access/project-access-api";

beforeEach(resetTestDatabase);

const migrationSql = readFileSync(
  resolve(
    import.meta.dirname,
    "../../apps/api/drizzle/0104_asygnuz_adopt_upstream_access.sql",
  ),
  "utf8",
);

async function runMigration() {
  for (const statement of migrationSql.split("--> statement-breakpoint")) {
    await db.execute(sql.raw(statement));
  }
}

async function visibleProjects(
  user: Parameters<typeof mockAuthenticatedSession>[0],
  workspaceId: string,
) {
  mockAuthenticatedSession(user);
  const response = await projectAccessApi()(
    `/project?workspaceId=${workspaceId}`,
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as { name: string }[];
  return body.map((project) => project.name).sort();
}

describe("0104 adopt upstream project access", () => {
  it("keeps what each member saw under the fork's project_member rules", async () => {
    const { user: owner, workspace } = await createWorkspaceMember({
      role: "owner",
    });
    const admin = await addWorkspaceMember(workspace.id, "admin");
    const a = await addWorkspaceMember(workspace.id);
    const b = await addWorkspaceMember(workspace.id);
    const c = await addWorkspaceMember(workspace.id);
    const p1 = await createProjectFixture({
      workspaceId: workspace.id,
      name: "P1",
      slug: "p1",
    });
    const p2 = await createProjectFixture({
      workspaceId: workspace.id,
      name: "P2",
      slug: "p2",
    });
    await createProjectFixture({
      workspaceId: workspace.id,
      name: "P3",
      slug: "p3",
    });
    await db.insert(schema.projectMemberTable).values([
      { projectId: p1.project.id, userId: a.id },
      { projectId: p2.project.id, userId: a.id },
      { projectId: p2.project.id, userId: b.id },
    ]);

    // Another workspace with no project_member rows must stay untouched.
    const other = await createWorkspaceMember({ role: "owner" });
    const otherMember = await addWorkspaceMember(other.workspace.id);
    await createProjectFixture({
      workspaceId: other.workspace.id,
      name: "Open",
      slug: "open",
    });

    await runMigration();
    await runMigration(); // idempotent

    expect(await visibleProjects(owner, workspace.id)).toEqual([
      "P1",
      "P2",
      "P3",
    ]);
    expect(await visibleProjects(admin, workspace.id)).toEqual([
      "P1",
      "P2",
      "P3",
    ]);
    expect(await visibleProjects(a, workspace.id)).toEqual(["P1", "P2", "P3"]);
    expect(await visibleProjects(b, workspace.id)).toEqual(["P2", "P3"]);
    expect(await visibleProjects(c, workspace.id)).toEqual(["P3"]);
    expect(await visibleProjects(otherMember, other.workspace.id)).toEqual([
      "Open",
    ]);

    const rules = await db.select().from(schema.workspaceMemberAccessTable);
    expect(rules).toHaveLength(3);
  });
});
