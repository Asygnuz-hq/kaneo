import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { capacityAccountTable } from "../../database/schema";
import { toClientCapacityView } from "../engine/client-view";
import { nonWorkingDays } from "../engine/calendar-days";
import { computeAccount } from "../engine/compute-account";
import { loadAccountInput } from "../load-account-input";

async function loadAccount(workspaceId: string, accountId: string) {
  const [account] = await db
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

/** The account's configuration combined with live data from its projects. */
export async function getLiveAccount(
  workspaceId: string,
  accountId: string,
  viewerId: string,
) {
  const account = await loadAccount(workspaceId, accountId);
  const loaded = await loadAccountInput(account, viewerId);
  const calculated = computeAccount(loaded.input);
  return {
    account,
    members: loaded.members,
    streams: loaded.streams.map(({ stream, projectName }) => {
      const { accountId: _accountId, ...rest } = stream;
      return { ...rest, projectName };
    }),
    allocations: loaded.allocations,
    calculated,
    calendarDays: nonWorkingDays({
      start: calculated.cycle.start,
      end: calculated.cycle.end,
      eveFactor: loaded.input.eveFactor,
      extras: loaded.input.calendarExtras,
    }),
    actualHours: loaded.actualHours,
    blockedTasks: loaded.blockedTasks,
  };
}

/** What the client would see: the same live data through the allowlist. */
export async function getClientView(
  workspaceId: string,
  accountId: string,
  viewerId: string,
) {
  const account = await loadAccount(workspaceId, accountId);
  const { input } = await loadAccountInput(account, viewerId);
  return toClientCapacityView(input, computeAccount(input));
}
