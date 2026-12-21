import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

const s3 = vi.hoisted(() => ({
  store: new Map<string, { body: Buffer; contentType: string }>(),
}));

vi.mock("../../apps/api/src/storage/s3", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../apps/api/src/storage/s3")>();
  return {
    ...actual,
    putObjectAtKey: vi.fn(
      async (key: string, body: Buffer, contentType: string) => {
        s3.store.set(key, { body, contentType });
      },
    ),
    getPrivateObject: vi.fn(async (key: string) => {
      const found = s3.store.get(key);
      if (!found) throw new Error("missing object");
      return {
        body: new Blob([new Uint8Array(found.body)]).stream(),
        contentType: found.contentType,
      };
    }),
  };
});

import db, { schema } from "../../apps/api/src/database";
import { createApp } from "../../apps/api/src/index";
import { initializePlugins } from "../../apps/api/src/plugins";
import updateTaskTitle from "../../apps/api/src/task/controllers/update-task-title";
import { resetTestDatabase } from "./helpers/database";
import {
  createProjectFixture,
  createWorkspaceMember,
} from "./helpers/fixtures";

// Upstream sends outgoing webhooks through destinationFetch (pinned DNS), not
// the global fetch these tests stub; route it back to the stub.
vi.mock("../../apps/api/src/import/destination-fetch", () => ({
  destinationFetch: (...args: Parameters<typeof fetch>) => fetch(...args),
}));

const SECRET = "test-mirror-secret";

function sign(body: string): string {
  return createHmac("sha256", SECRET).update(body).digest("hex");
}

async function postEvent(
  app: ReturnType<typeof createApp>["app"],
  event: unknown,
) {
  const body = JSON.stringify(event);
  return app.request("/api/external-mirror/financieramente", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Kaneo-Signature": sign(body),
    },
    body,
  });
}

function taskEvent(
  event: string,
  overrides?: {
    id?: string;
    title?: string;
    status?: string;
    priority?: string;
    projectName?: string;
    assignee?: { name: string | null; email?: string | null } | null;
    data?: Record<string, unknown>;
  },
) {
  return {
    event,
    timestamp: new Date().toISOString(),
    integration: { type: "generic-webhook" },
    project: {
      id: "ext-project",
      name: overrides?.projectName ?? "Tecnología",
      workspaceId: "ext-ws",
    },
    task: {
      id: overrides?.id ?? "ext-task-1",
      number: 42,
      title: overrides?.title ?? "Arreglar el bug del portal",
      status: overrides?.status ?? "to-do",
      statusName: "Recibida",
      priority: overrides?.priority ?? "medium",
      url: "https://to-do.financieramentecu.com/task/ext-task-1",
      assignee: overrides?.assignee ?? null,
    },
    actor: { id: "ext-user-1", name: "Andrés Agudelo" },
    data: overrides?.data ?? {},
  };
}

async function findMirroredTask(externalTaskId: string) {
  const [row] = await db
    .select()
    .from(schema.externalTaskMirrorTable)
    .where(eq(schema.externalTaskMirrorTable.externalTaskId, externalTaskId));
  return row ?? null;
}

// The event -> plugin wiring only exists once the server starts; without it
// the "nothing is sent back out" test below would pass without proving a thing.
beforeAll(() => {
  initializePlugins();
});

beforeEach(async () => {
  await resetTestDatabase();
  process.env.FINANCIEREMENTE_MIRROR_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.FINANCIEREMENTE_MIRROR_SECRET;
  delete process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID;
});

describe("external mirror webhook", () => {
  it("404s when the mirror is not configured (no target project set)", async () => {
    const { app } = createApp();
    const response = await postEvent(app, taskEvent("task.created"));
    expect(response.status).toBe(404);
  });

  it("rejects a request with a missing or wrong signature", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    const body = JSON.stringify(taskEvent("task.created"));
    const response = await app.request("/api/external-mirror/financieramente", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Kaneo-Signature": "0".repeat(64),
      },
      body,
    });
    expect(response.status).toBe(400);
  });

  it("creates a local task on task.created and records the mirror mapping", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project, columns } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    const response = await postEvent(
      app,
      taskEvent("task.created", { id: "ext-task-created" }),
    );
    expect(response.status).toBe(200);

    const mirror = await findMirroredTask("ext-task-created");
    expect(mirror).not.toBeNull();

    const [localTask] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
    expect(localTask?.title).toBe("Arreglar el bug del portal");
    expect(localTask?.projectId).toBe(project.id);
    expect(localTask?.columnId).toBe(columns.todo.id);
  });

  it("is idempotent: a repeated task.created does not create a second local task", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(app, taskEvent("task.created", { id: "ext-task-dup" }));
    await postEvent(app, taskEvent("task.created", { id: "ext-task-dup" }));

    const tasks = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.projectId, project.id));
    expect(tasks).toHaveLength(1);
  });

  it("moves the mirrored task's column on task.status_changed", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project, columns } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(app, taskEvent("task.created", { id: "ext-task-move" }));
    const response = await postEvent(
      app,
      taskEvent("task.status_changed", {
        id: "ext-task-move",
        status: "done",
      }),
    );
    expect(response.status).toBe(200);

    const mirror = await findMirroredTask("ext-task-move");
    const [localTask] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
    expect(localTask?.status).toBe("done");
    expect(localTask?.columnId).toBe(columns.done.id);
    expect(localTask?.completedAt).not.toBeNull();
  });

  it("falls back to the planned virtual status for an unknown incoming status", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", {
        id: "ext-task-weird-status",
        status: "some-unknown-slug",
      }),
    );

    const mirror = await findMirroredTask("ext-task-weird-status");
    const [localTask] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
    expect(localTask?.status).toBe("planned");
  });

  it("updates title, description, priority and due date on the mirrored task", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(app, taskEvent("task.created", { id: "ext-task-edit" }));

    await postEvent(
      app,
      taskEvent("task.title_changed", {
        id: "ext-task-edit",
        title: "Nuevo título",
      }),
    );
    await postEvent(
      app,
      taskEvent("task.description_changed", {
        id: "ext-task-edit",
        data: { oldDescription: "", newDescription: "Nueva descripción" },
      }),
    );
    await postEvent(
      app,
      taskEvent("task.priority_changed", {
        id: "ext-task-edit",
        priority: "urgent",
      }),
    );
    await postEvent(
      app,
      taskEvent("task.due_date_changed", {
        id: "ext-task-edit",
        data: { newDueDate: "2026-10-01T00:00:00.000Z" },
      }),
    );

    const mirror = await findMirroredTask("ext-task-edit");
    const [localTask] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
    expect(localTask?.title).toBe("Nuevo título");
    expect(localTask?.description).toContain("Nueva descripción");
    expect(localTask?.description).toContain("Reflejado desde Kaneo Mia");
    expect(localTask?.priority).toBe("urgent");
    expect(localTask?.dueDate?.toISOString()).toBe("2026-10-01T00:00:00.000Z");
  });

  it("deletes the local task and its mirror row on task.deleted", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(app, taskEvent("task.created", { id: "ext-task-del" }));
    const mirror = await findMirroredTask("ext-task-del");
    expect(mirror).not.toBeNull();

    const response = await postEvent(
      app,
      taskEvent("task.deleted", { id: "ext-task-del" }),
    );
    expect(response.status).toBe(200);

    const [localTask] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
    expect(localTask).toBeUndefined();
    expect(await findMirroredTask("ext-task-del")).toBeNull();
  });

  it("ignores an event for a task it never mirrored", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    const response = await postEvent(
      app,
      taskEvent("task.title_changed", { id: "never-seen", title: "x" }),
    );
    expect(response.status).toBe(200);

    const tasks = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.projectId, project.id));
    expect(tasks).toHaveLength(0);
  });

  it("is a no-op (breaks the echo loop) when the incoming status already matches", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project, columns } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(app, taskEvent("task.created", { id: "ext-task-echo" }));
    const mirror = await findMirroredTask("ext-task-echo");

    const [before] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));

    const response = await postEvent(
      app,
      taskEvent("task.status_changed", {
        id: "ext-task-echo",
        status: "to-do",
      }),
    );
    expect(response.status).toBe(200);

    const [after] = await db
      .select()
      .from(schema.taskTable)
      .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
    expect(after?.updatedAt.getTime()).toBe(before?.updatedAt.getTime());
    expect(columns.todo.id).toBe(after?.columnId);
  });

  it("registers the reverse mapping with kaneo-mia right after creating a mirror", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;
    process.env.FINANCIEREMENTE_BASE_URL = "http://kaneo-mia.test";
    process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS = "true";

    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ registered: true }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", { id: "ext-task-callback" }),
    );

    const mirror = await findMirroredTask("ext-task-callback");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
      string,
      { body: string; headers: Record<string, string> },
    ];
    expect(calledUrl).toBe(
      "http://kaneo-mia.test/api/external-mirror/register",
    );
    expect(JSON.parse(calledInit.body)).toEqual({
      externalTaskId: mirror?.localTaskId,
      localTaskId: "ext-task-callback",
    });
    expect(calledInit.headers["X-Kaneo-Signature"]).toBe(
      createHmac("sha256", SECRET).update(calledInit.body).digest("hex"),
    );

    vi.unstubAllGlobals();
    delete process.env.FINANCIEREMENTE_BASE_URL;
    delete process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS;
  });

  it("does not fail the mirror event when the reverse-registration callback fails", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;
    process.env.FINANCIEREMENTE_BASE_URL = "http://kaneo-mia.test";
    process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS = "true";

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValue(
          new Error("connection refused"),
        ) as unknown as typeof fetch,
    );

    const { app } = createApp();
    const response = await postEvent(
      app,
      taskEvent("task.created", { id: "ext-task-callback-fails" }),
    );
    expect(response.status).toBe(200);
    expect(await findMirroredTask("ext-task-callback-fails")).not.toBeNull();

    vi.unstubAllGlobals();
    delete process.env.FINANCIEREMENTE_BASE_URL;
    delete process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS;
  });

  it("labels a mirrored task with its origin project so multiple kaneo-mia projects stay distinguishable", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", {
        id: "ext-task-comisiones",
        projectName: "Comisiones",
      }),
    );
    await postEvent(
      app,
      taskEvent("task.created", {
        id: "ext-task-tecnologia",
        projectName: "Tecnología",
      }),
    );

    const comisiones = await findMirroredTask("ext-task-comisiones");
    const tecnologia = await findMirroredTask("ext-task-tecnologia");

    const comisionesLabels = await db
      .select()
      .from(schema.labelTable)
      .where(eq(schema.labelTable.taskId, comisiones?.localTaskId ?? ""));
    const tecnologiaLabels = await db
      .select()
      .from(schema.labelTable)
      .where(eq(schema.labelTable.taskId, tecnologia?.localTaskId ?? ""));

    expect(comisionesLabels.map((l) => l.name)).toEqual(["Comisiones"]);
    expect(tecnologiaLabels.map((l) => l.name)).toEqual(["Tecnología"]);
    // Same project name must always resolve to the same color, run after run.
    expect(comisionesLabels[0]?.color).not.toBe(tecnologiaLabels[0]?.color);
  });

  it("does not duplicate the origin label on a repeated task.created", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", { id: "ext-task-label-dup" }),
    );
    await postEvent(
      app,
      taskEvent("task.created", { id: "ext-task-label-dup" }),
    );

    const mirror = await findMirroredTask("ext-task-label-dup");
    const labels = await db
      .select()
      .from(schema.labelTable)
      .where(eq(schema.labelTable.taskId, mirror?.localTaskId ?? ""));
    expect(labels).toHaveLength(1);
  });

  it("mirrors a comment onto the mirrored task, attributed to kaneo-mia", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(app, taskEvent("task.created", { id: "ext-task-comment" }));
    const mirror = await findMirroredTask("ext-task-comment");

    const response = await postEvent(
      app,
      taskEvent("task.comment_created", {
        id: "ext-task-comment",
        data: {
          comment: "**Andrés Agudelo** commented:\n> Ya casi queda",
          content: "Ya casi queda",
        },
      }),
    );
    expect(response.status).toBe(200);

    const activities = await db
      .select()
      .from(schema.activityTable)
      .where(eq(schema.activityTable.taskId, mirror?.localTaskId ?? ""));
    const comment = activities.find((a) => a.type === "comment");
    // the text as written, under its real author -- not a "Kaneo Mia" bot
    expect(comment?.content).toBe("Ya casi queda");
    expect(comment?.userId).toBeNull();
    expect(comment?.externalUserName).toBe("Andrés Agudelo");
  });

  it("attaches the kaneo-mia assignee as an external assignee on creation", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", {
        id: "ext-task-assignee",
        assignee: {
          name: "Jorge Agudelo",
          email: "jorge@financieramentecu.com",
        },
      }),
    );

    const mirror = await findMirroredTask("ext-task-assignee");
    const assignees = await db
      .select({ name: schema.externalContactTable.name })
      .from(schema.taskExternalAssigneeTable)
      .innerJoin(
        schema.externalContactTable,
        eq(
          schema.externalContactTable.id,
          schema.taskExternalAssigneeTable.externalContactId,
        ),
      )
      .where(
        eq(schema.taskExternalAssigneeTable.taskId, mirror?.localTaskId ?? ""),
      );
    expect(assignees.map((a) => a.name)).toEqual(["Jorge Agudelo"]);
  });

  it("reuses the same external contact across mirrored tasks instead of duplicating it", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", {
        id: "ext-task-assignee-a",
        assignee: { name: "Jorge Agudelo" },
      }),
    );
    await postEvent(
      app,
      taskEvent("task.created", {
        id: "ext-task-assignee-b",
        assignee: { name: "Jorge Agudelo" },
      }),
    );

    const contacts = await db
      .select()
      .from(schema.externalContactTable)
      .where(eq(schema.externalContactTable.workspaceId, owner.workspace.id));
    expect(contacts).toHaveLength(1);
  });

  it("updates the external assignee on task.assignee_changed", async () => {
    const owner = await createWorkspaceMember({ role: "owner" });
    const { project } = await createProjectFixture({
      workspaceId: owner.workspace.id,
    });
    process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;

    const { app } = createApp();
    await postEvent(
      app,
      taskEvent("task.created", { id: "ext-task-reassign" }),
    );
    const response = await postEvent(
      app,
      taskEvent("task.assignee_changed", {
        id: "ext-task-reassign",
        assignee: { name: "Andrés Agudelo" },
      }),
    );
    expect(response.status).toBe(200);

    const mirror = await findMirroredTask("ext-task-reassign");
    const assignees = await db
      .select({ name: schema.externalContactTable.name })
      .from(schema.taskExternalAssigneeTable)
      .innerJoin(
        schema.externalContactTable,
        eq(
          schema.externalContactTable.id,
          schema.taskExternalAssigneeTable.externalContactId,
        ),
      )
      .where(
        eq(schema.taskExternalAssigneeTable.taskId, mirror?.localTaskId ?? ""),
      );
    expect(assignees.map((a) => a.name)).toContain("Andrés Agudelo");
  });

  describe("descriptions and files", () => {
    async function setup() {
      const owner = await createWorkspaceMember({ role: "owner" });
      const { project } = await createProjectFixture({
        workspaceId: owner.workspace.id,
      });
      process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;
      process.env.FINANCIEREMENTE_BASE_URL = "http://kaneo-mia.test";
      process.env.KANEO_API_URL = "http://asygnuz.test/api";
      process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS = "true";
      process.env.S3_ENDPOINT = "http://s3.test";
      process.env.S3_BUCKET = "test-bucket";
      s3.store.clear();
      return { project };
    }

    function stubSender(files: Record<string, string>) {
      const fetchMock = vi.fn(async (url: string) => {
        const id = String(url).split("/").pop() ?? "";
        const content = files[id];
        if (content === undefined) return new Response("no", { status: 404 });
        return new Response(content, {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "X-Kaneo-Filename": encodeURIComponent("informe final.pdf"),
          },
        });
      });
      vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
      return fetchMock;
    }

    afterEach(() => {
      vi.unstubAllGlobals();
      delete process.env.FINANCIEREMENTE_BASE_URL;
      delete process.env.KANEO_API_URL;
      delete process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS;
      delete process.env.S3_ENDPOINT;
      delete process.env.S3_BUCKET;
    });

    async function localTask(externalId: string) {
      const mirror = await findMirroredTask(externalId);
      const [task] = await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
      return task;
    }

    it("copies the full description on create and localizes its file links", async () => {
      await setup();
      const fetchMock = stubSender({ abc123: "PDFBYTES" });
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "ext-desc",
          data: {
            description:
              "Ver [informe](http://kaneo-mia.test/api/asset/abc123) y de nuevo http://kaneo-mia.test/api/asset/abc123",
          },
        }),
      );

      const task = await localTask("ext-desc");
      const [asset] = await db
        .select()
        .from(schema.assetTable)
        .where(eq(schema.assetTable.taskId, task?.id ?? ""));
      expect(asset?.filename).toBe("informe final.pdf");
      expect(asset?.kind).toBe("attachment");
      expect(s3.store.size).toBe(1);
      // the same file linked twice is fetched and stored once
      const assetCalls = fetchMock.mock.calls.filter((c) =>
        String(c[0]).includes("/external-mirror/asset/"),
      );
      expect(assetCalls).toHaveLength(1);
      expect(task?.description).toContain(
        `http://asygnuz.test/api/asset/${asset?.id}`,
      );
      expect(task?.description).not.toContain("kaneo-mia.test/api/asset");
      expect(task?.description).toContain("Reflejado desde Kaneo Mia");
    });

    it("keeps the original link when the file can't be fetched", async () => {
      await setup();
      stubSender({});
      const { app } = createApp();
      const response = await postEvent(
        app,
        taskEvent("task.created", {
          id: "ext-broken",
          data: {
            description: "[x](http://kaneo-mia.test/api/asset/gone999)",
          },
        }),
      );
      expect(response.status).toBe(200);
      const task = await localTask("ext-broken");
      expect(task?.description).toContain("kaneo-mia.test/api/asset/gone999");
    });

    it("rewrites file links inside a mirrored comment", async () => {
      await setup();
      stubSender({ zzz1: "IMG" });
      const { app } = createApp();
      await postEvent(app, taskEvent("task.created", { id: "ext-c" }));
      await postEvent(
        app,
        taskEvent("task.comment_created", {
          id: "ext-c",
          data: {
            comment:
              "**Ana** commented:\n> mira [foto](http://kaneo-mia.test/api/asset/zzz1)",
          },
        }),
      );
      const task = await localTask("ext-c");
      const activities = await db
        .select()
        .from(schema.activityTable)
        .where(eq(schema.activityTable.taskId, task?.id ?? ""));
      const comment = activities.find((a) => a.type === "comment");
      expect(comment?.content).toContain("http://asygnuz.test/api/asset/");
      expect(comment?.content).not.toContain("kaneo-mia.test");
      const [asset] = await db
        .select()
        .from(schema.assetTable)
        .where(eq(schema.assetTable.taskId, task?.id ?? ""));
      expect(asset?.activityId).toBe(comment?.id);
    });

    it("appends a file to the description on task.attachment_added, once", async () => {
      await setup();
      stubSender({ att77: "DATA" });
      const { app } = createApp();
      await postEvent(app, taskEvent("task.created", { id: "ext-att" }));
      for (let i = 0; i < 2; i++) {
        await postEvent(
          app,
          taskEvent("task.attachment_added", {
            id: "ext-att",
            data: { asset: { id: "att77", filename: "informe final.pdf" } },
          }),
        );
      }
      const task = await localTask("ext-att");
      const links = task?.description?.match(/asygnuz\.test\/api\/asset\//g);
      expect(links).toHaveLength(1);
      const assets = await db
        .select()
        .from(schema.assetTable)
        .where(eq(schema.assetTable.taskId, task?.id ?? ""));
      expect(assets).toHaveLength(1);
    });

    it("serves an asset to a correctly signed request and refuses others", async () => {
      const { project } = await setup();
      const { app } = createApp();
      await postEvent(app, taskEvent("task.created", { id: "ext-serve" }));
      const task = await localTask("ext-serve");
      const key = `t/${project.id}/${task?.id}/file.pdf`;
      s3.store.set(key, {
        body: Buffer.from("HELLO"),
        contentType: "application/pdf",
      });
      const [asset] = await db
        .insert(schema.assetTable)
        .values({
          workspaceId: project.workspaceId,
          projectId: project.id,
          taskId: task?.id ?? "",
          objectKey: key,
          filename: "ñandú.pdf",
          mimeType: "application/pdf",
          size: 5,
          kind: "attachment",
          surface: "description",
        })
        .returning();
      const id = asset?.id ?? "";
      const sig = createHmac("sha256", SECRET).update(id).digest("hex");

      const ok = await app.request(`/api/external-mirror/asset/${id}`, {
        headers: { "X-Kaneo-Signature": sig },
      });
      expect(ok.status).toBe(200);
      expect(await ok.text()).toBe("HELLO");
      expect(decodeURIComponent(ok.headers.get("x-kaneo-filename") ?? "")).toBe(
        "ñandú.pdf",
      );

      const bad = await app.request(`/api/external-mirror/asset/${id}`, {
        headers: { "X-Kaneo-Signature": "00".repeat(32) },
      });
      expect(bad.status).toBe(400);
      const none = await app.request(`/api/external-mirror/asset/${id}`);
      expect(none.status).toBe(400);
      const missing = await app.request("/api/external-mirror/asset/nope", {
        headers: {
          "X-Kaneo-Signature": createHmac("sha256", SECRET)
            .update("nope")
            .digest("hex"),
        },
      });
      expect(missing.status).toBe(404);
    });
  });

  describe("hierarchy, assignee and echoes", () => {
    async function setup() {
      const owner = await createWorkspaceMember({ role: "owner" });
      const { project } = await createProjectFixture({
        workspaceId: owner.workspace.id,
      });
      process.env.FINANCIEREMENTE_MIRROR_PROJECT_ID = project.id;
      return { owner, project };
    }

    async function localOf(externalId: string) {
      const mirror = await findMirroredTask(externalId);
      const [task] = await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, mirror?.localTaskId ?? ""));
      return task;
    }

    function withTask(
      event: string,
      id: string,
      extra: Record<string, unknown>,
    ) {
      const base = taskEvent(event, { id });
      return { ...base, task: { ...base.task, ...extra } };
    }

    async function labelsOn(externalId: string) {
      const task = await localOf(externalId);
      const rows = await db
        .select({ name: schema.labelTable.name })
        .from(schema.labelTable)
        .where(eq(schema.labelTable.taskId, task?.id ?? ""));
      return rows.map((r) => r.name);
    }

    it("relabels a task when kaneo-mia moves it to a different one of their own projects", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "mv-1",
          projectName: "Service Desk",
        }),
      );
      expect(await labelsOn("mv-1")).toEqual(["Service Desk"]);

      await postEvent(
        app,
        taskEvent("task.moved", {
          id: "mv-1",
          status: "in-progress",
          data: {
            fromProjectName: "Service Desk",
            toProjectName: "Tecnología",
          },
        }),
      );
      expect(await labelsOn("mv-1")).toEqual(["Tecnología"]);
      expect((await localOf("mv-1"))?.status).toBe("in-progress");
    });

    it("does not touch the label on an ordinary status_changed (no project rename data)", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", { id: "mv-2", projectName: "Comisiones" }),
      );
      await postEvent(
        app,
        taskEvent("task.status_changed", { id: "mv-2", status: "in-progress" }),
      );
      expect(await labelsOn("mv-2")).toEqual(["Comisiones"]);
    });

    it("is idempotent: repeating the same move does not duplicate or drop the label", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "mv-3",
          projectName: "UAT - Pruebas QA",
        }),
      );
      const moved = taskEvent("task.moved", {
        id: "mv-3",
        status: "to-do",
        data: {
          fromProjectName: "UAT - Pruebas QA",
          toProjectName: "Comisiones",
        },
      });
      await postEvent(app, moved);
      await postEvent(app, moved);
      expect(await labelsOn("mv-3")).toEqual(["Comisiones"]);
    });

    it("keeps a story as a story (their historia de usuario)", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(app, withTask("task.created", "st-1", { type: "story" }));
      expect((await localOf("st-1"))?.issueType).toBe("story");
    });

    it("hangs a child under its parent, creating the parent when never seen", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        withTask("task.created", "child-1", {
          type: "task",
          parent: { id: "story-9", title: "Historia madre", type: "story" },
        }),
      );

      const parent = await localOf("story-9");
      const child = await localOf("child-1");
      expect(parent?.title).toBe("Historia madre");
      expect(parent?.issueType).toBe("story");
      const [relation] = await db
        .select()
        .from(schema.taskRelationTable)
        .where(eq(schema.taskRelationTable.targetTaskId, child?.id ?? ""));
      expect(relation?.sourceTaskId).toBe(parent?.id);
      expect(relation?.relationType).toBe("subtask");
    });

    it("does not duplicate the link or the parent on repeated events", async () => {
      await setup();
      const { app } = createApp();
      const event = withTask("task.created", "child-2", {
        parent: { id: "story-2", title: "Madre", type: "story" },
      });
      await postEvent(app, event);
      await postEvent(app, { ...event, event: "task.status_changed" });
      await postEvent(app, { ...event, event: "task.parent_changed" });

      const relations = await db.select().from(schema.taskRelationTable);
      expect(relations).toHaveLength(1);
      const tasks = await db.select().from(schema.taskTable);
      expect(tasks).toHaveLength(2);
    });

    it("links a task that already existed once its parent arrives", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(app, withTask("task.created", "late-1", {}));
      await postEvent(
        app,
        withTask("task.parent_changed", "late-1", {
          parent: { id: "story-3", title: "Llegó después", type: "story" },
        }),
      );
      const relations = await db.select().from(schema.taskRelationTable);
      expect(relations).toHaveLength(1);
    });

    it("assigns the real member when the email matches, instead of an external contact", async () => {
      const { owner } = await setup();
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "as-1",
          assignee: { name: "Otro Nombre", email: owner.user.email },
        }),
      );
      const task = await localOf("as-1");
      expect(task?.userId).toBe(owner.user.id);
      const contacts = await db.select().from(schema.externalContactTable);
      expect(contacts).toHaveLength(0);
    });

    it("falls back to an external contact when the email is not a member", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "as-2",
          assignee: { name: "Nadie Aquí", email: "nadie@otra-empresa.com" },
        }),
      );
      const task = await localOf("as-2");
      expect(task?.userId).toBeNull();
      const contacts = await db.select().from(schema.externalContactTable);
      expect(contacts.map((c) => c.name)).toEqual(["Nadie Aquí"]);
    });

    it("attaches their changes to OUR task when it reports being a mirror of it", async () => {
      const { owner, project } = await setup();
      const [ours] = await db
        .insert(schema.taskTable)
        .values({
          projectId: project.id,
          title: "Nacida en Asygnuz",
          description: "Descripción original",
          status: "to-do",
          priority: "low",
          number: 900,
          position: 1,
        })
        .returning();
      if (!ours) throw new Error("seed failed");
      void owner;

      const { app } = createApp();
      await postEvent(
        app,
        withTask("task.status_changed", "mia-copy-1", {
          status: "done",
          mirroredFrom: ours.id,
        }),
      );

      const tasks = await db.select().from(schema.taskTable);
      expect(tasks).toHaveLength(1);
      expect((await findMirroredTask("mia-copy-1"))?.localTaskId).toBe(ours.id);
      const [after] = await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, ours.id));
      expect(after?.status).toBe("done");

      // their copy being deleted or re-described must not touch the original
      await postEvent(
        app,
        withTask("task.description_changed", "mia-copy-1", {
          mirroredFrom: ours.id,
        }),
      );
      await postEvent(
        app,
        withTask("task.deleted", "mia-copy-1", { mirroredFrom: ours.id }),
      );
      const [still] = await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, ours.id));
      expect(still?.description).toBe("Descripción original");
    });

    it("does not send the comment it mirrors back out to kaneo-mia", async () => {
      const { owner, project } = await setup();
      process.env.FINANCIEREMENTE_BASE_URL = "http://kaneo-mia.test";
      process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS = "true";
      await db.insert(schema.integrationTable).values({
        projectId: project.id,
        type: "generic-webhook",
        isActive: true,
        config: JSON.stringify({
          webhookUrl: "http://kaneo-mia.test/api/external-mirror/asygnuz",
          events: {
            taskCommentCreated: true,
            taskCreated: true,
            taskTitleChanged: true,
          },
        }),
      });
      const fetchMock = vi
        .fn()
        .mockResolvedValue(new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

      const { app } = createApp();
      await postEvent(app, taskEvent("task.created", { id: "echo-1" }));
      await postEvent(
        app,
        taskEvent("task.comment_created", {
          id: "echo-1",
          data: { comment: "**Ana** commented:\n> hola" },
        }),
      );
      // let any fire-and-forget event handlers run
      await new Promise((resolve) => setTimeout(resolve, 200));

      const toWebhook = () =>
        fetchMock.mock.calls.filter((c) =>
          String(c[0]).endsWith("/api/external-mirror/asygnuz"),
        );
      // everything the mirror itself applied stayed silent...
      expect(toWebhook()).toHaveLength(0);

      // ...while a person's own edit on the same task does go out (control:
      // proves the wiring is live, so the silence above means something)
      const mirror = await findMirroredTask("echo-1");
      await updateTaskTitle({
        id: mirror?.localTaskId ?? "",
        title: "Editado por una persona",
        currentUserId: owner.user.id,
      });
      await vi.waitFor(() => expect(toWebhook()).toHaveLength(1));

      vi.unstubAllGlobals();
      delete process.env.FINANCIEREMENTE_BASE_URL;
      delete process.env.KANEO_ALLOW_PRIVATE_WEBHOOK_DESTINATIONS;
    });

    it("applies title, priority, due date and description edits from kaneo-mia", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(app, taskEvent("task.created", { id: "ed-1" }));
      await postEvent(
        app,
        withTask("task.title_changed", "ed-1", { title: "Título nuevo" }),
      );
      await postEvent(
        app,
        withTask("task.priority_changed", "ed-1", { priority: "urgent" }),
      );
      await postEvent(app, {
        ...taskEvent("task.due_date_changed", { id: "ed-1" }),
        data: { newDueDate: "2026-10-01T00:00:00.000Z" },
      });
      await postEvent(app, {
        ...taskEvent("task.description_changed", { id: "ed-1" }),
        data: {
          newDescription:
            "Texto editado\n\nReflejado desde Kaneo Mia: https://x/y",
        },
      });
      const task = await localOf("ed-1");
      expect(task?.title).toBe("Título nuevo");
      expect(task?.priority).toBe("urgent");
      expect(task?.dueDate?.toISOString()).toBe("2026-10-01T00:00:00.000Z");
      // their footnote comes off and ours goes on -- never both
      expect(task?.description).toBe(
        "Texto editado\n\nReflejado desde Kaneo Mia: https://to-do.financieramentecu.com/task/ext-task-1",
      );
    });

    it("clears the assignee when kaneo-mia unassigns, and replaces rather than piles up", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "un-1",
          assignee: { name: "Primera Persona", email: null },
        }),
      );
      await postEvent(
        app,
        taskEvent("task.assignee_changed", {
          id: "un-1",
          assignee: { name: "Segunda Persona", email: null },
        }),
      );
      let contacts = await db
        .select({ name: schema.externalContactTable.name })
        .from(schema.taskExternalAssigneeTable)
        .innerJoin(
          schema.externalContactTable,
          eq(
            schema.externalContactTable.id,
            schema.taskExternalAssigneeTable.externalContactId,
          ),
        );
      expect(contacts.map((c) => c.name)).toEqual(["Segunda Persona"]);

      await postEvent(app, taskEvent("task.unassigned", { id: "un-1" }));
      contacts = await db
        .select({ name: schema.externalContactTable.name })
        .from(schema.taskExternalAssigneeTable)
        .innerJoin(
          schema.externalContactTable,
          eq(
            schema.externalContactTable.id,
            schema.taskExternalAssigneeTable.externalContactId,
          ),
        );
      expect(contacts).toHaveLength(0);
    });

    it("lets their description edits through to OUR task without adding a note", async () => {
      const { project } = await setup();
      const [ours] = await db
        .insert(schema.taskTable)
        .values({
          projectId: project.id,
          title: "Nacida aquí",
          description: "Original",
          status: "to-do",
          priority: "low",
          number: 901,
          position: 1,
        })
        .returning();
      if (!ours) throw new Error("seed failed");
      const { app } = createApp();
      await postEvent(
        app,
        withTask("task.status_changed", "copy-2", { mirroredFrom: ours.id }),
      );
      await postEvent(app, {
        ...withTask("task.description_changed", "copy-2", {
          mirroredFrom: ours.id,
        }),
        data: {
          newDescription: "Editado en Mía\n\nReflejado desde Kaneo de Asygnuz.",
        },
      });
      const [after] = await db
        .select()
        .from(schema.taskTable)
        .where(eq(schema.taskTable.id, ours.id));
      expect(after?.description).toBe("Editado en Mía");
    });

    it("carries start and due dates on creation, and fills them in on a task that lacks them", async () => {
      await setup();
      const { app } = createApp();
      await postEvent(
        app,
        withTask("task.created", "dt-1", {
          startDate: "2026-09-24T12:00:00.000Z",
          dueDate: "2026-09-26T12:00:00.000Z",
        }),
      );
      const created = await localOf("dt-1");
      expect(created?.startDate?.toISOString()).toBe(
        "2026-09-24T12:00:00.000Z",
      );
      expect(created?.dueDate?.toISOString()).toBe("2026-09-26T12:00:00.000Z");

      // a task mirrored earlier with no dates gets them on the next snapshot,
      // but a date it already has is never overwritten
      await postEvent(app, withTask("task.created", "dt-2", {}));
      await postEvent(
        app,
        withTask("task.status_changed", "dt-2", {
          startDate: "2026-10-01T12:00:00.000Z",
          dueDate: "2026-10-03T12:00:00.000Z",
        }),
      );
      expect((await localOf("dt-2"))?.dueDate?.toISOString()).toBe(
        "2026-10-03T12:00:00.000Z",
      );
      await postEvent(
        app,
        withTask("task.status_changed", "dt-2", {
          dueDate: "2027-01-01T12:00:00.000Z",
        }),
      );
      expect((await localOf("dt-2"))?.dueDate?.toISOString()).toBe(
        "2026-10-03T12:00:00.000Z",
      );
    });

    it("assigns by name when the email doesn't match, ignoring case and accents", async () => {
      const { owner } = await setup();
      await db
        .update(schema.userTable)
        .set({ name: "Juan Manuel Márin" })
        .where(eq(schema.userTable.id, owner.user.id));
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "nm-1",
          assignee: { name: "  juan MANUEL marin ", email: "otro@x.com" },
        }),
      );
      expect((await localOf("nm-1"))?.userId).toBe(owner.user.id);
      expect(await db.select().from(schema.externalContactTable)).toHaveLength(
        0,
      );
    });

    it("never guesses between two members with the same name", async () => {
      const { owner } = await setup();
      const twin = await createWorkspaceMember({ userName: "Gemelo Uno" });
      await db
        .update(schema.userTable)
        .set({ name: "Nombre Repetido" })
        .where(eq(schema.userTable.id, owner.user.id));
      await db
        .update(schema.userTable)
        .set({ name: "Nombre Repetido" })
        .where(eq(schema.userTable.id, twin.user.id));
      await db.insert(schema.workspaceUserTable).values({
        workspaceId: owner.workspace.id,
        userId: twin.user.id,
        role: "member",
        joinedAt: new Date(),
      });
      const { app } = createApp();
      await postEvent(
        app,
        taskEvent("task.created", {
          id: "nm-2",
          assignee: { name: "Nombre Repetido", email: null },
        }),
      );
      expect((await localOf("nm-2"))?.userId).toBeNull();
      const contacts = await db.select().from(schema.externalContactTable);
      expect(contacts.map((c) => c.name)).toEqual(["Nombre Repetido"]);
    });
  });
});
