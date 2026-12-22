import { and, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  capacityAccountMemberTable,
  capacityAllocationTable,
  capacityStreamTable,
  userTable,
  workspaceUserTable,
} from "../../database/schema";
import { publishEvent } from "../../events";
import { bumpVersion } from "../account-version";

type MemberValues = Partial<typeof capacityAccountMemberTable.$inferInsert>;

export async function upsertMember(
  workspaceId: string,
  accountId: string,
  userId: string,
  { version, ...values }: MemberValues & { version?: number },
) {
  const result = await db.transaction(async (tx) => {
    const newVersion = await bumpVersion(tx, workspaceId, accountId, version);
    const [person] = await tx
      .select({ name: userTable.name })
      .from(workspaceUserTable)
      .innerJoin(userTable, eq(userTable.id, workspaceUserTable.userId))
      .where(
        and(
          eq(workspaceUserTable.workspaceId, workspaceId),
          eq(workspaceUserTable.userId, userId),
        ),
      );
    if (!person) {
      throw new HTTPException(400, {
        message: "User is not a member of the workspace",
      });
    }
    const [row] = await tx
      .insert(capacityAccountMemberTable)
      .values({ ...values, accountId, userId })
      .onConflictDoUpdate({
        target: [
          capacityAccountMemberTable.accountId,
          capacityAccountMemberTable.userId,
        ],
        // An empty update still needs a column to return the existing row.
        set: Object.keys(values).length ? values : { userId },
      })
      .returning();
    if (!row) throw new HTTPException(500, { message: "Failed to save" });
    return {
      userId: row.userId,
      name: person.name,
      roleLabel: row.roleLabel,
      dailyHours: row.dailyHours,
      hoursTbc: row.hoursTbc,
      allocationTbc: row.allocationTbc,
      noReserve: row.noReserve,
      note: row.note,
      version: newVersion,
    };
  });
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return result;
}

export async function removeMember(
  workspaceId: string,
  accountId: string,
  userId: string,
  version?: number,
) {
  await db.transaction(async (tx) => {
    const newVersion = await bumpVersion(tx, workspaceId, accountId, version);
    const streams = tx
      .select({ id: capacityStreamTable.id })
      .from(capacityStreamTable)
      .where(eq(capacityStreamTable.accountId, accountId));
    // A person leaving the account leaves its allocations too.
    await tx
      .delete(capacityAllocationTable)
      .where(
        and(
          eq(capacityAllocationTable.userId, userId),
          inArray(capacityAllocationTable.streamId, streams),
        ),
      );
    const removed = await tx
      .delete(capacityAccountMemberTable)
      .where(
        and(
          eq(capacityAccountMemberTable.accountId, accountId),
          eq(capacityAccountMemberTable.userId, userId),
        ),
      )
      .returning({ id: capacityAccountMemberTable.id });
    if (removed.length === 0) {
      throw new HTTPException(404, { message: "Member not in the account" });
    }
    return newVersion;
  });
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return { id: userId };
}
