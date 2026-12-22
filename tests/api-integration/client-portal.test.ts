import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  generateOpaqueToken,
  hashToken,
} from "../../apps/api/src/client-auth/tokens";
import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import {
  addClientConnection,
  deliverToClientConnections,
} from "../../apps/api/src/ws/client-connections";
import { mockAnonymousSession, mockAuthenticatedSession } from "./helpers/auth";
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
  if (!account) throw new Error("client not created");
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
  return { account, cookie: `kaneo_client_session=${token}` };
}

function request(
  cookie: string | null,
  path: string,
  init: { method?: string; body?: unknown } = {},
) {
  const { app } = createApp();
  return app.request(`/api/client-portal${path}`, {
    method: init.method ?? "GET",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
}

describe("API integration: client portal", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    mockAnonymousSession();
  });

  it("rejects requests without a valid client session", async () => {
    expect((await request(null, "/projects")).status).toBe(401);
    expect(
      (await request("kaneo_client_session=nope", "/tickets")).status,
    ).toBe(401);
  });

  it("does not authenticate a client cookie against the internal API", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const client = await seedClient("a@example.com", [project.id]);
    const { app } = createApp();
    const response = await app.request(
      `/api/task/tasks/${project.id}?workspaceId=${member.workspace.id}`,
      { headers: { cookie: client.cookie } },
    );
    expect(response.status).toBe(401);
  });

  it("scopes projects, ticket creation and ticket detail to the client", async () => {
    const member = await createWorkspaceMember();
    const { project: granted } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const { project: other } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const a = await seedClient("a@example.com", [granted.id]);
    const b = await seedClient("b@example.com", [granted.id]);

    const projects = await (await request(a.cookie, "/projects")).json();
    expect(projects.map((p: { id: string }) => p.id)).toEqual([granted.id]);

    const denied = await request(a.cookie, "/tickets", {
      method: "POST",
      body: { projectId: other.id, title: "nope" },
    });
    expect(denied.status).toBe(404);

    const created = await request(a.cookie, "/tickets", {
      method: "POST",
      body: { projectId: granted.id, title: "Help" },
    });
    expect(created.status).toBe(201);
    const ticket = await created.json();
    expect(ticket.requestedByClientId).toBe(a.account.id);

    expect((await request(a.cookie, `/tickets/${ticket.id}`)).status).toBe(200);
    // Same project, different client: must not see it.
    expect((await request(b.cookie, `/tickets/${ticket.id}`)).status).toBe(404);
    expect(
      (
        await request(b.cookie, `/tickets/${ticket.id}/comments`, {
          method: "POST",
          body: { content: "hi" },
        })
      ).status,
    ).toBe(404);

    const comment = await request(a.cookie, `/tickets/${ticket.id}/comments`, {
      method: "POST",
      body: { content: "more info" },
    });
    expect(comment.status).toBe(201);
    const detail = await (
      await request(a.cookie, `/tickets/${ticket.id}`)
    ).json();
    expect(detail.comments).toHaveLength(1);
    expect(detail.comments[0].fromTeam).toBe(false);
  });

  it("hides internal team comments from the client", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const client = await seedClient("a@example.com", [project.id]);
    const created = await request(client.cookie, "/tickets", {
      method: "POST",
      body: { projectId: project.id, title: "Help" },
    });
    const ticket = await created.json();
    await request(client.cookie, `/tickets/${ticket.id}/comments`, {
      method: "POST",
      body: { content: "client says hi" },
    });
    await db.insert(schema.activityTable).values([
      {
        taskId: ticket.id,
        type: "comment",
        userId: member.user.id,
        content: "internal: customer is difficult",
      },
      {
        taskId: ticket.id,
        type: "comment",
        userId: member.user.id,
        content: "team reply for the client",
        eventData: { visibleToClient: true },
      },
      {
        taskId: ticket.id,
        type: "comment",
        content: "synced from github",
        externalUserName: "octocat",
        externalSource: "github",
        externalUrl: "https://example.com/1",
      },
    ]);

    const response = await request(client.cookie, `/tickets/${ticket.id}`);
    const detail = await response.json();
    expect(detail.comments.map((c: { content: string }) => c.content)).toEqual([
      "client says hi",
      "team reply for the client",
    ]);
    expect(JSON.stringify(detail)).not.toContain("internal:");
    expect(JSON.stringify(detail)).not.toContain("github");
  });

  it("shows team replies to the client only when posted with visibleToClient", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const client = await seedClient("a@example.com", [project.id]);
    const ticket = await (
      await request(client.cookie, "/tickets", {
        method: "POST",
        body: { projectId: project.id, title: "Help" },
      })
    ).json();

    mockAuthenticatedSession(member.user);
    const { app } = createApp();
    const reply = (comment: string, visibleToClient?: boolean) =>
      app.request("/api/activity/comment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          taskId: ticket.id,
          comment,
          ...(visibleToClient === undefined ? {} : { visibleToClient }),
        }),
      });
    expect((await reply("internal note")).status).toBe(200);
    expect((await reply("still internal", false)).status).toBe(200);
    expect((await reply("hello client", true)).status).toBe(200);

    const detail = await (
      await request(client.cookie, `/tickets/${ticket.id}`)
    ).json();
    expect(detail.comments.map((c: { content: string }) => c.content)).toEqual([
      "hello client",
    ]);
  });

  it("sends WebSocket signals only for the client's own tickets", async () => {
    const member = await createWorkspaceMember();
    const { project } = await createProjectFixture({
      workspaceId: member.workspace.id,
    });
    const a = await seedClient("a@example.com", [project.id]);
    const b = await seedClient("b@example.com", [project.id]);
    const [own] = await db
      .insert(schema.taskTable)
      .values({
        projectId: project.id,
        title: "own",
        number: 1,
        position: 1,
        requestedByClientId: a.account.id,
      })
      .returning();
    const [internal] = await db
      .insert(schema.taskTable)
      .values({
        projectId: project.id,
        title: "internal",
        number: 2,
        position: 2,
      })
      .returning();
    if (!own || !internal) throw new Error("tasks not created");

    const wsA = { send: vi.fn(), close: vi.fn() };
    const wsB = { send: vi.fn(), close: vi.fn() };
    // biome-ignore lint/suspicious/noExplicitAny: minimal WSContext stub
    addClientConnection(project.id, wsA as any, a.account.id);
    // biome-ignore lint/suspicious/noExplicitAny: minimal WSContext stub
    addClientConnection(project.id, wsB as any, b.account.id);

    const message = { projectId: project.id };
    await deliverToClientConnections(project.id, {
      ...message,
      type: "TASK_UPDATED",
      taskId: own.id,
    });
    await deliverToClientConnections(project.id, {
      ...message,
      type: "TASK_UPDATED",
      taskId: internal.id,
    });
    await deliverToClientConnections(project.id, {
      ...message,
      type: "TASKS_REORDERED",
      taskId: own.id,
    });

    expect(wsA.send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(wsA.send.mock.calls[0][0])).toEqual({
      type: "TASK_UPDATED",
      projectId: project.id,
      taskId: own.id,
    });
    expect(wsB.send).not.toHaveBeenCalled();

    // Revoking project access stops the signals.
    await db.delete(schema.clientProjectAccessTable);
    await deliverToClientConnections(project.id, {
      ...message,
      type: "TASK_UPDATED",
      taskId: own.id,
    });
    expect(wsA.send).toHaveBeenCalledTimes(1);
  });
});
