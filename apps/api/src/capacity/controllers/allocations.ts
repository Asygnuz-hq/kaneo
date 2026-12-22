import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  capacityAccountMemberTable,
  capacityAllocationTable,
  capacityStreamTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { bumpVersion } from "../account-version";

export async function setAllocation(
  workspaceId: string,
  accountId: string,
  streamId: string,
  userId: string,
  hoursPerDay: number,
  version?: number,
) {
  const result = await db.transaction(async (tx) => {
    const newVersion = await bumpVersion(tx, workspaceId, accountId, version);
    const [stream] = await tx
      .select({ id: capacityStreamTable.id })
      .from(capacityStreamTable)
      .where(
        and(
          eq(capacityStreamTable.id, streamId),
          eq(capacityStreamTable.accountId, accountId),
        ),
      );
    if (!stream) throw new HTTPException(404, { message: "Stream not found" });
    const [member] = await tx
      .select({ id: capacityAccountMemberTable.id })
      .from(capacityAccountMemberTable)
      .where(
        and(
          eq(capacityAccountMemberTable.accountId, accountId),
          eq(capacityAccountMemberTable.userId, userId),
        ),
      );
    if (!member) {
      throw new HTTPException(400, {
        message: "Add the person to the account before assigning hours",
      });
    }
    await tx
      .insert(capacityAllocationTable)
      .values({ streamId, userId, hoursPerDay })
      .onConflictDoUpdate({
        target: [
          capacityAllocationTable.streamId,
          capacityAllocationTable.userId,
        ],
        set: { hoursPerDay },
      });
    return { streamId, userId, hoursPerDay, version: newVersion };
  });
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return result;
}

export async function removeAllocation(
  workspaceId: string,
  accountId: string,
  streamId: string,
  userId: string,
  version?: number,
) {
  await db.transaction(async (tx) => {
    await bumpVersion(tx, workspaceId, accountId, version);
    const [stream] = await tx
      .select({ id: capacityStreamTable.id })
      .from(capacityStreamTable)
      .where(
        and(
          eq(capacityStreamTable.id, streamId),
          eq(capacityStreamTable.accountId, accountId),
        ),
      );
    if (!stream) throw new HTTPException(404, { message: "Stream not found" });
    const removed = await tx
      .delete(capacityAllocationTable)
      .where(
        and(
          eq(capacityAllocationTable.streamId, streamId),
          eq(capacityAllocationTable.userId, userId),
        ),
      )
      .returning({ id: capacityAllocationTable.id });
    if (removed.length === 0) {
      throw new HTTPException(404, { message: "Allocation not found" });
    }
  });
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return { id: `${streamId}:${userId}` };
}
