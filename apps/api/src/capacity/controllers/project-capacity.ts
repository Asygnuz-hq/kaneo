import { and, eq, gte, inArray, isNull, lte, notInArray } from "drizzle-orm";
import db from "../../database";
import {
  capacityAccountTable,
  capacityAllocationTable,
  capacityStreamTable,
  userTable,
  workspaceAbsenceTable,
} from "../../database/schema";
import { assertProjectAccess } from "../../project-access/assert-project-access";
import { teamDayEntries } from "../calendar-extras";
import { buildCalendar, sumFactor, withAbsences } from "../engine/calendar";
import { addDays } from "../engine/dates";
import { aggregatePending } from "../engine/pending-hours";
import { loadLive } from "../load-account-input";

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Load against agreed hours for one board over the next `weeks`. Only what is
 * agreed with this project is itemised; everything the same people give to
 * other streams comes back as a single "other" figure. No rates, no account
 * or stream names.
 */
export async function getProjectCapacity(
  workspaceId: string,
  projectId: string,
  viewerId: string,
  weeks: number,
) {
  await assertProjectAccess(viewerId, projectId);
  const start = new Date().toISOString().slice(0, 10);
  const end = addDays(start, weeks * 7 - 1);

  const linked = await db
    .select({
      stream: capacityStreamTable,
      eveFactor: capacityAccountTable.eveFactor,
    })
    .from(capacityStreamTable)
    .innerJoin(
      capacityAccountTable,
      eq(capacityAccountTable.id, capacityStreamTable.accountId),
    )
    .where(
      and(
        eq(capacityStreamTable.projectId, projectId),
        eq(capacityAccountTable.workspaceId, workspaceId),
        isNull(capacityAccountTable.archivedAt),
      ),
    );
  const horizon = { start, end, weeks };
  const first = linked[0];
  if (!first) {
    return {
      linked: false,
      horizon: { ...horizon, workingDays: 0 },
      people: [],
      unassignedPendingH: 0,
      tasksWithoutEstimate: 0,
    };
  }

  const absences = await db
    .select()
    .from(workspaceAbsenceTable)
    .where(
      and(
        eq(workspaceAbsenceTable.workspaceId, workspaceId),
        lte(workspaceAbsenceTable.startDate, end),
        gte(workspaceAbsenceTable.endDate, start),
      ),
    );
  const extras = teamDayEntries(absences);
  const calendars = new Map<number, ReturnType<typeof buildCalendar>>();
  const calendar = (eveFactor: number) => {
    let cal = calendars.get(eveFactor);
    if (!cal) {
      cal = buildCalendar({ start, end, eveFactor, extras });
      calendars.set(eveFactor, cal);
    }
    return cal;
  };
  const hoursIn = (userId: string, eveFactor: number, hoursPerDay: number) =>
    hoursPerDay *
    sumFactor(
      withAbsences(
        calendar(eveFactor).factor,
        absences
          .filter((a) => a.kind === "absence" && a.userId === userId)
          .map((a) => ({ start: a.startDate, end: a.endDate })),
      ),
      start,
      end,
    );

  const linkedIds = linked.map((l) => l.stream.id);
  const eveOf = new Map(linked.map((l) => [l.stream.id, l.eveFactor]));
  const mine = await db
    .select()
    .from(capacityAllocationTable)
    .where(inArray(capacityAllocationTable.streamId, linkedIds));
  const live = await loadLive(
    [projectId],
    [{ stream: first.stream }],
    start,
    end,
    [],
  );
  const load = aggregatePending(live.tasks);

  const userIds = [
    ...new Set([
      ...mine.map((a) => a.userId),
      ...load.perStreamUser.map((p) => p.userId),
    ]),
  ];
  const [names, others] = userIds.length
    ? await Promise.all([
        db
          .select({ id: userTable.id, name: userTable.name })
          .from(userTable)
          .where(inArray(userTable.id, userIds)),
        db
          .select({
            userId: capacityAllocationTable.userId,
            hoursPerDay: capacityAllocationTable.hoursPerDay,
            eveFactor: capacityAccountTable.eveFactor,
          })
          .from(capacityAllocationTable)
          .innerJoin(
            capacityStreamTable,
            eq(capacityStreamTable.id, capacityAllocationTable.streamId),
          )
          .innerJoin(
            capacityAccountTable,
            eq(capacityAccountTable.id, capacityStreamTable.accountId),
          )
          .where(
            and(
              eq(capacityAccountTable.workspaceId, workspaceId),
              isNull(capacityAccountTable.archivedAt),
              inArray(capacityAllocationTable.userId, userIds),
              notInArray(capacityAllocationTable.streamId, linkedIds),
            ),
          ),
      ])
    : [[], []];
  const nameOf = new Map(names.map((n) => [n.id, n.name]));

  const people = userIds
    .map((userId) => ({
      userId,
      name: nameOf.get(userId) ?? "",
      assignedH: round(
        mine
          .filter((a) => a.userId === userId)
          .reduce(
            (sum, a) =>
              sum +
              hoursIn(userId, eveOf.get(a.streamId) ?? 0.5, a.hoursPerDay),
            0,
          ),
      ),
      pendingH: round(
        load.perStreamUser
          .filter((p) => p.userId === userId)
          .reduce((sum, p) => sum + p.hours, 0),
      ),
      otherH: round(
        others
          .filter((o) => o.userId === userId)
          .reduce(
            (sum, o) => sum + hoursIn(userId, o.eveFactor, o.hoursPerDay),
            0,
          ),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    linked: true,
    horizon: {
      ...horizon,
      workingDays: round(
        sumFactor(calendar(first.eveFactor).factor, start, end),
      ),
    },
    people,
    unassignedPendingH: round(
      load.unassigned.reduce((sum, u) => sum + u.hours, 0),
    ),
    tasksWithoutEstimate: load.withoutEstimate.reduce(
      (sum, w) => sum + w.count,
      0,
    ),
  };
}
