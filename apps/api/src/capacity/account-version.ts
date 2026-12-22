import { and, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type db from "../database";
import { capacityAccountTable } from "../database/schema";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The account in that workspace, or 404 (an id from another workspace is the same as unknown). */
export async function lockAccount(
  tx: Pick<Tx, "select">,
  workspaceId: string,
  accountId: string,
) {
  const [account] = await tx
    .select()
    .from(capacityAccountTable)
    .where(
      and(
        eq(capacityAccountTable.id, accountId),
        eq(capacityAccountTable.workspaceId, workspaceId),
      ),
    );
  if (!account) {
    throw new HTTPException(404, { message: "Capacity account not found" });
  }
  return account;
}

/**
 * Bumps the account version inside the caller's transaction (which also locks
 * the row). When `expected` is sent and differs, someone else changed the
 * account first: 409, so a stale tab cannot overwrite a newer version.
 */
export async function bumpVersion(
  tx: Tx,
  workspaceId: string,
  accountId: string,
  expected?: number,
) {
  const [row] = await tx
    .update(capacityAccountTable)
    .set({ version: sql`${capacityAccountTable.version} + 1` })
    .where(
      and(
        eq(capacityAccountTable.id, accountId),
        eq(capacityAccountTable.workspaceId, workspaceId),
        expected === undefined
          ? undefined
          : eq(capacityAccountTable.version, expected),
      ),
    )
    .returning({ version: capacityAccountTable.version });
  if (row) return row.version;
  await lockAccount(tx, workspaceId, accountId);
  throw new HTTPException(409, {
    message: "The account changed since you loaded it. Reload and try again.",
  });
}

export function isUniqueViolation(error: unknown) {
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? error.cause
      : error;
  return cause instanceof Error && "code" in cause && cause.code === "23505";
}
