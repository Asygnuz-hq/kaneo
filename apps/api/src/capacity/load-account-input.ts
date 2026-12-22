import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import db from "../database";
import {
  capacityAccountMemberTable,
  capacityAllocationTable,
  capacityStreamTable,
  columnTable,
  projectTable,
  taskRelationTable,
  taskTable,
  timeEntryTable,
  userTable,
  workspaceAbsenceTable,
} from "../database/schema";
import { projectAccessCondition } from "../project-access/project-access-condition";
import { taskAssignment } from "../project-metrics/task-assignment";
import { teamDayEntries } from "./calendar-extras";
import { addDays } from "./engine/dates";
import type { AccountInput } from "./engine/compute-account";
import { type OpenTask, progressFromColumn } from "./engine/pending-hours";
import type { capacityAccountTable } from "../database/schema";

type Account = typeof capacityAccountTable.$inferSelect;

const todayIso = () => new Date().toISOString().slice(0, 10);
const isoOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * Config of the account plus live data from the linked projects, shaped for
 * the engine. Only projects the viewer can access contribute tasks and hours;
 * a null viewer (the client portal, which authorizes per account) sees every
 * linked project, since the view only exposes aggregates.
 */
export async function loadAccountInput(
  account: Account,
  viewerId: string | null,
) {
  const [members, streams, allocations] = await Promise.all([
    db
      .select({
        userId: capacityAccountMemberTable.userId,
        name: userTable.name,
        roleLabel: capacityAccountMemberTable.roleLabel,
        dailyHours: capacityAccountMemberTable.dailyHours,
        hoursTbc: capacityAccountMemberTable.hoursTbc,
        allocationTbc: capacityAccountMemberTable.allocationTbc,
        noReserve: capacityAccountMemberTable.noReserve,
        note: capacityAccountMemberTable.note,
      })
      .from(capacityAccountMemberTable)
      .innerJoin(userTable, eq(userTable.id, capacityAccountMemberTable.userId))
      .where(eq(capacityAccountMemberTable.accountId, account.id))
      .orderBy(asc(userTable.name)),
    db
      .select({
        stream: capacityStreamTable,
        projectName: projectTable.name,
      })
      .from(capacityStreamTable)
      .leftJoin(
        projectTable,
        eq(projectTable.id, capacityStreamTable.projectId),
      )
      .where(eq(capacityStreamTable.accountId, account.id))
      .orderBy(
        asc(capacityStreamTable.position),
        asc(capacityStreamTable.name),
      ),
    db
      .select({
        streamId: capacityAllocationTable.streamId,
        userId: capacityAllocationTable.userId,
        hoursPerDay: capacityAllocationTable.hoursPerDay,
      })
      .from(capacityAllocationTable)
      .innerJoin(
        capacityStreamTable,
        eq(capacityStreamTable.id, capacityAllocationTable.streamId),
      )
      .where(eq(capacityStreamTable.accountId, account.id)),
  ]);

  const cycleStart = account.cycleStart ?? todayIso();
  const cycleEnd = account.cycleEnd ?? addDays(cycleStart, 27);

  const absences = await db
    .select()
    .from(workspaceAbsenceTable)
    .where(
      and(
        eq(workspaceAbsenceTable.workspaceId, account.workspaceId),
        lte(workspaceAbsenceTable.startDate, cycleEnd),
        gte(workspaceAbsenceTable.endDate, cycleStart),
      ),
    );

  const linked = streams.flatMap((s) =>
    s.stream.projectId ? [s.stream.projectId] : [],
  );
  const accessible = linked.length
    ? (
        await db
          .select({ id: projectTable.id })
          .from(projectTable)
          .where(
            and(
              inArray(projectTable.id, linked),
              isNull(projectTable.archivedAt),
              viewerId
                ? projectAccessCondition(viewerId, projectTable.id)
                : undefined,
            ),
          )
      ).map((p) => p.id)
    : [];
  const live = await loadLive(
    accessible,
    streams,
    cycleStart,
    cycleEnd,
    members,
  );

  const input: AccountInput = {
    name: account.name,
    clientLabel: account.clientLabel,
    hoursPerDay: account.hoursPerDay,
    reservePct: account.reservePct,
    eveFactor: account.eveFactor,
    cycleStart,
    cycleEnd,
    clientPending: account.clientPending,
    members: members.map((m) => ({
      userId: m.userId,
      name: m.name,
      roleLabel: m.roleLabel,
      dailyHours: m.dailyHours,
      hoursTbc: m.hoursTbc,
      allocationTbc: m.allocationTbc,
      noReserve: m.noReserve,
      absences: absences
        .filter((a) => a.kind === "absence" && a.userId === m.userId)
        .map((a) => ({ start: a.startDate, end: a.endDate })),
    })),
    streams: streams.map(({ stream: s }) => ({
      id: s.id,
      name: s.name,
      kind: s.kind,
      businessUnits: s.businessUnits,
      apps: s.apps,
      startDate: s.startDate,
      endDate: s.endDate,
      projectedEnd: s.projectedEnd,
      projectedEndNote: s.projectedEndNote,
      color: s.color,
      position: s.position,
    })),
    allocations,
    tasks: live.tasks,
    calendarExtras: teamDayEntries(absences),
    milestones: live.milestones,
  };
  return { input, members, streams, allocations, ...live };
}

export async function loadLive(
  projectIds: string[],
  streams: { stream: typeof capacityStreamTable.$inferSelect }[],
  cycleStart: string,
  cycleEnd: string,
  members: { userId: string }[],
) {
  const empty = {
    tasks: [] as OpenTask[],
    actualHours: [] as { userId: string; hours: number }[],
    blockedTasks: [] as { streamId: string; count: number }[],
    milestones: [] as { streamId: string; title: string; date: string }[],
  };
  if (projectIds.length === 0) return empty;
  const streamOf = new Map(
    streams.flatMap(({ stream }) =>
      stream.projectId ? [[stream.projectId, stream.id] as const] : [],
    ),
  );

  const columns = await db
    .select({
      id: columnTable.id,
      projectId: columnTable.projectId,
      isFinal: columnTable.isFinal,
    })
    .from(columnTable)
    .where(inArray(columnTable.projectId, projectIds))
    .orderBy(asc(columnTable.position));
  const columnsByProject = new Map<string, typeof columns>();
  for (const c of columns) {
    columnsByProject.set(c.projectId, [
      ...(columnsByProject.get(c.projectId) ?? []),
      c,
    ]);
  }

  const assignment = taskAssignment();
  const rows = await db
    .select({
      id: taskTable.id,
      projectId: taskTable.projectId,
      estimatedHours: taskTable.estimatedHours,
      dueDate: taskTable.dueDate,
      columnId: taskTable.columnId,
      isFinal: columnTable.isFinal,
      assigneeId: assignment.userId,
    })
    .from(taskTable)
    .leftJoin(assignment, eq(assignment.taskId, taskTable.id))
    .leftJoin(columnTable, eq(columnTable.id, taskTable.columnId))
    .where(
      and(
        inArray(taskTable.projectId, projectIds),
        or(isNull(columnTable.isFinal), eq(columnTable.isFinal, false)),
      ),
    );

  const byTask = new Map<string, OpenTask>();
  for (const r of rows) {
    const streamId = streamOf.get(r.projectId);
    if (!streamId) continue;
    let task = byTask.get(r.id);
    if (!task) {
      const cols = columnsByProject.get(r.projectId) ?? [];
      const index = cols.findIndex((c) => c.id === r.columnId);
      task = {
        streamId,
        estimatedHours: r.estimatedHours,
        progress:
          index < 0
            ? 0
            : progressFromColumn({ index, count: cols.length, isFinal: false }),
        assigneeIds: [],
        dueDate: isoOf(r.dueDate),
      };
      byTask.set(r.id, task);
    }
    if (r.assigneeId) task.assigneeIds.push(r.assigneeId);
  }

  // Open tasks that wait on another open task ("blocks" relation).
  const openIds = [...byTask.keys()];
  const blockedByStream = new Map<string, number>();
  if (openIds.length) {
    const relations = await db
      .select({ target: taskRelationTable.targetTaskId })
      .from(taskRelationTable)
      .where(
        and(
          eq(taskRelationTable.relationType, "blocks"),
          inArray(taskRelationTable.sourceTaskId, openIds),
          inArray(taskRelationTable.targetTaskId, openIds),
        ),
      );
    for (const id of new Set(relations.map((r) => r.target))) {
      const streamId = byTask.get(id)?.streamId;
      if (streamId)
        blockedByStream.set(streamId, (blockedByStream.get(streamId) ?? 0) + 1);
    }
  }

  // Done milestones stay on the Gantt, so this ignores the open-task filter.
  const milestoneRows = await db
    .select({
      projectId: taskTable.projectId,
      title: taskTable.title,
      dueDate: taskTable.dueDate,
      startDate: taskTable.startDate,
    })
    .from(taskTable)
    .where(
      and(
        inArray(taskTable.projectId, projectIds),
        eq(taskTable.isMilestone, true),
      ),
    );
  const milestones = milestoneRows
    .flatMap((m) => {
      const streamId = streamOf.get(m.projectId);
      const date = isoOf(m.dueDate ?? m.startDate);
      return streamId && date ? [{ streamId, title: m.title, date }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const memberIds = members.map((m) => m.userId);
  const logged = memberIds.length
    ? await db
        .select({
          userId: timeEntryTable.userId,
          seconds: sql<number>`coalesce(sum(${timeEntryTable.duration}), 0)::int`,
        })
        .from(timeEntryTable)
        .innerJoin(taskTable, eq(taskTable.id, timeEntryTable.taskId))
        .where(
          and(
            inArray(taskTable.projectId, projectIds),
            inArray(timeEntryTable.userId, memberIds),
            gte(timeEntryTable.startTime, new Date(`${cycleStart}T00:00:00Z`)),
            lte(
              timeEntryTable.startTime,
              new Date(`${addDays(cycleEnd, 1)}T00:00:00Z`),
            ),
          ),
        )
        .groupBy(timeEntryTable.userId)
    : [];

  return {
    tasks: [...byTask.values()],
    actualHours: logged.flatMap((l) =>
      l.userId ? [{ userId: l.userId, hours: l.seconds / 3600 }] : [],
    ),
    milestones,
    blockedTasks: [...blockedByStream].map(([streamId, count]) => ({
      streamId,
      count,
    })),
  };
}
