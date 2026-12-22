import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { capacityStreamTable, projectTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { bumpVersion, isUniqueViolation, type Tx } from "../account-version";

type StreamValues = Partial<typeof capacityStreamTable.$inferInsert>;

async function assertProjectInWorkspace(
  tx: Tx,
  workspaceId: string,
  projectId: string | null | undefined,
) {
  if (!projectId) return;
  const [project] = await tx
    .select({ id: projectTable.id })
    .from(projectTable)
    .where(
      and(
        eq(projectTable.id, projectId),
        eq(projectTable.workspaceId, workspaceId),
      ),
    );
  if (!project) {
    throw new HTTPException(400, {
      message: "Project not found in this workspace",
    });
  }
}

function toResult(
  row: typeof capacityStreamTable.$inferSelect,
  projectName: string | null,
  version: number,
) {
  const { accountId: _accountId, ...rest } = row;
  return { ...rest, projectName, version };
}

async function saveStream(
  workspaceId: string,
  accountId: string,
  streamId: string | null,
  { version, ...values }: StreamValues & { version?: number },
) {
  try {
    const result = await db.transaction(async (tx) => {
      const newVersion = await bumpVersion(tx, workspaceId, accountId, version);
      await assertProjectInWorkspace(tx, workspaceId, values.projectId);
      const [row] = streamId
        ? await tx
            .update(capacityStreamTable)
            .set(values)
            .where(
              and(
                eq(capacityStreamTable.id, streamId),
                eq(capacityStreamTable.accountId, accountId),
              ),
            )
            .returning()
        : await tx
            .insert(capacityStreamTable)
            .values({ ...(values as { name: string }), accountId })
            .returning();
      if (!row) throw new HTTPException(404, { message: "Stream not found" });
      const [project] = row.projectId
        ? await tx
            .select({ name: projectTable.name })
            .from(projectTable)
            .where(eq(projectTable.id, row.projectId))
        : [];
      return toResult(row, project?.name ?? null, newVersion);
    });
    await publishEvent("capacity.account_changed", { workspaceId, accountId });
    return result;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HTTPException(409, {
        message: "That project is already a stream of this account",
      });
    }
    throw error;
  }
}

export const createStream = (
  workspaceId: string,
  accountId: string,
  values: StreamValues & { name: string; version?: number },
) => saveStream(workspaceId, accountId, null, values);

export const updateStream = (
  workspaceId: string,
  accountId: string,
  streamId: string,
  values: StreamValues & { version?: number },
) => saveStream(workspaceId, accountId, streamId, values);

export async function deleteStream(
  workspaceId: string,
  accountId: string,
  streamId: string,
  version?: number,
) {
  await db.transaction(async (tx) => {
    await bumpVersion(tx, workspaceId, accountId, version);
    const removed = await tx
      .delete(capacityStreamTable)
      .where(
        and(
          eq(capacityStreamTable.id, streamId),
          eq(capacityStreamTable.accountId, accountId),
        ),
      )
      .returning({ id: capacityStreamTable.id });
    if (removed.length === 0) {
      throw new HTTPException(404, { message: "Stream not found" });
    }
  });
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return { id: streamId };
}
