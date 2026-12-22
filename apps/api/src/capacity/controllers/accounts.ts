import { and, desc, eq, isNull } from "drizzle-orm";
import db from "../../database";
import { capacityAccountTable } from "../../database/schema";
import { publishEvent } from "../../events";
import { bumpVersion, lockAccount } from "../account-version";
import { HTTPException } from "hono/http-exception";

type AccountValues = Partial<typeof capacityAccountTable.$inferInsert>;

export async function listAccounts(workspaceId: string) {
  return db
    .select()
    .from(capacityAccountTable)
    .where(
      and(
        eq(capacityAccountTable.workspaceId, workspaceId),
        isNull(capacityAccountTable.archivedAt),
      ),
    )
    .orderBy(desc(capacityAccountTable.createdAt));
}

function assertCycle(start?: string | null, end?: string | null) {
  if (start && end && end < start) {
    throw new HTTPException(400, {
      message: "cycleEnd must not be before cycleStart",
    });
  }
}

export async function createAccount(
  workspaceId: string,
  values: AccountValues & { name: string },
) {
  assertCycle(values.cycleStart, values.cycleEnd);
  const [created] = await db
    .insert(capacityAccountTable)
    .values({ ...values, workspaceId })
    .returning();
  if (!created) {
    throw new HTTPException(500, { message: "Failed to create the account" });
  }
  await publishEvent("capacity.account_changed", {
    workspaceId,
    accountId: created.id,
  });
  return created;
}

export async function updateAccount(
  workspaceId: string,
  accountId: string,
  {
    version,
    archived,
    ...rest
  }: AccountValues & { version: number; archived?: boolean },
) {
  const values: AccountValues =
    archived === undefined
      ? rest
      : { ...rest, archivedAt: archived ? new Date() : null };
  const updated = await db.transaction(async (tx) => {
    const current = await lockAccount(tx, workspaceId, accountId);
    assertCycle(
      values.cycleStart === undefined ? current.cycleStart : values.cycleStart,
      values.cycleEnd === undefined ? current.cycleEnd : values.cycleEnd,
    );
    await bumpVersion(tx, workspaceId, accountId, version);
    const [row] = await tx
      .update(capacityAccountTable)
      .set(values)
      .where(eq(capacityAccountTable.id, accountId))
      .returning();
    return row;
  });
  if (!updated) {
    throw new HTTPException(500, { message: "Failed to update the account" });
  }
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return updated;
}

export async function deleteAccount(workspaceId: string, accountId: string) {
  const deleted = await db
    .delete(capacityAccountTable)
    .where(
      and(
        eq(capacityAccountTable.id, accountId),
        eq(capacityAccountTable.workspaceId, workspaceId),
      ),
    )
    .returning({ id: capacityAccountTable.id });
  if (deleted.length === 0) {
    throw new HTTPException(404, { message: "Capacity account not found" });
  }
  await publishEvent("capacity.account_changed", { workspaceId, accountId });
  return { id: accountId };
}
