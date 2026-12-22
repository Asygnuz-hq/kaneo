import {
  buildCalendar,
  type CalendarEntry,
  sumFactor,
  withAbsences,
} from "./calendar";
import { consumeAllocation } from "./no-double-count";
import { aggregatePending, type OpenTask } from "./pending-hours";
import { type PendingItem, buildPendingItems } from "./pending-items";
import { personDay } from "./person-day";
import { streamCycle, type StreamCycle } from "./stream-cycle";
import { trafficLight, utilization } from "./traffic-light";
import type { Light, StreamKind } from "./types";

export type AccountMember = {
  userId: string;
  name: string;
  roleLabel: string | null;
  /** Hours per day in this account; null = the account's hoursPerDay. */
  dailyHours: number | null;
  hoursTbc: boolean;
  allocationTbc: boolean;
  noReserve: boolean;
  absences: { start: string; end: string }[];
};

export type AccountStream = {
  id: string;
  name: string;
  kind: StreamKind;
  businessUnits: string[];
  apps: string | null;
  startDate: string | null;
  endDate: string | null;
  projectedEnd: string | null;
  projectedEndNote: string | null;
  color: string | null;
  position: number;
};

export type AccountInput = {
  name: string;
  clientLabel: string | null;
  hoursPerDay: number;
  reservePct: number;
  eveFactor: number;
  cycleStart: string;
  cycleEnd: string;
  clientPending: string | null;
  members: AccountMember[];
  streams: AccountStream[];
  allocations: { streamId: string; userId: string; hoursPerDay: number }[];
  /** Open tasks of the linked projects, read live. */
  tasks: OpenTask[];
  /** Team-wide holidays/eves stored in workspace_absence. */
  calendarExtras?: CalendarEntry[];
  /** Dated milestone tasks of the linked projects, for the client Gantt. */
  milestones?: { streamId: string; title: string; date: string }[];
};

export type PersonResult = {
  userId: string;
  jornada: number;
  reserveH: number;
  supportH: number;
  projectH: number;
  assignedH: number;
  freeH: number;
  overloadH: number;
  unassignedH: number;
  segments: { streamId: string; kind: StreamKind; hours: number }[];
  /** Cycle totals, in hours. */
  netCycleH: number;
  occupiedCycleH: number;
  extraCycleH: number;
  util: number | null;
  light: Light;
};

export type StreamResult = {
  id: string;
  hoursPerDay: number;
  quotaH: number;
  pendingH: number;
  coveredH: number;
  extraH: number;
  unassignedPendingH: number;
  tasksWithoutEstimate: number;
  /** Share of estimated work already done, null when nothing is estimated. */
  progressPct: number | null;
  util: number | null;
  cycle: StreamCycle;
  light: Light;
};

export type AccountResult = {
  cycle: { start: string; end: string; factorDays: number };
  people: PersonResult[];
  streams: StreamResult[];
  totals: {
    capacityH: number;
    reserveH: number;
    freeH: number;
    overloadH: number;
    byKind: Record<StreamKind, number>;
    util: number | null;
    light: Light;
  };
  pending: PendingItem[];
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const MAX_CYCLE_DAYS = 400;

export function computeAccount(input: AccountInput): AccountResult {
  const cycleStart = input.cycleStart;
  let cycleEnd = input.cycleEnd < cycleStart ? cycleStart : input.cycleEnd;
  const limit = new Date(`${cycleStart}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + MAX_CYCLE_DAYS);
  const limitIso = limit.toISOString().slice(0, 10);
  if (cycleEnd > limitIso) cycleEnd = limitIso;

  const cal = buildCalendar({
    start: cycleStart,
    end: cycleEnd,
    eveFactor: input.eveFactor,
    extras: input.calendarExtras,
  });
  const cycleFactor = sumFactor(cal.factor, cycleStart, cycleEnd);
  const streamById = new Map(input.streams.map((s) => [s.id, s]));
  const load = aggregatePending(input.tasks);
  const allocOf = (userId: string, streamId: string) =>
    input.allocations.find(
      (a) => a.userId === userId && a.streamId === streamId,
    )?.hoursPerDay ?? 0;
  const pendingOf = (userId: string, streamId: string) =>
    load.perStreamUser.find(
      (x) => x.userId === userId && x.streamId === streamId,
    )?.hours ?? 0;

  // Days a stream is active inside the cycle, for a given day-factor.
  const windowOf = (s: AccountStream) =>
    s.kind === "project"
      ? {
          start:
            s.startDate && s.startDate > cycleStart ? s.startDate : cycleStart,
          end: s.endDate && s.endDate < cycleEnd ? s.endDate : cycleEnd,
        }
      : { start: cycleStart, end: cycleEnd };

  const streamAcc = new Map(
    input.streams.map((s) => [s.id, { quotaH: 0, coveredH: 0, extraH: 0 }]),
  );

  let loadExtra = 0;
  let loadPending = 0;
  let loadQuota = 0;
  const people: PersonResult[] = input.members.map((m) => {
    const segments = input.streams
      .map((s) => ({
        streamId: s.id,
        kind: s.kind,
        hours: allocOf(m.userId, s.id),
      }))
      .filter((x) => x.hours > 0);
    const day = personDay({
      jornada: m.dailyHours ?? input.hoursPerDay,
      reservePct: input.reservePct,
      noReserve: m.noReserve,
      allocations: segments,
    });
    const pf = withAbsences(cal.factor, m.absences);
    let occupied = 0;
    let extraTotal = 0;
    let quotaTotal = 0;
    let pendingTotal = 0;
    // A stream with pending work but no allocation for this person is all extra.
    const streamIds = new Set([
      ...segments.map((x) => x.streamId),
      ...load.perStreamUser
        .filter((x) => x.userId === m.userId)
        .map((x) => x.streamId),
    ]);
    for (const sid of streamIds) {
      const s = streamById.get(sid);
      if (!s) continue;
      const w = windowOf(s);
      const quota = allocOf(m.userId, sid) * sumFactor(pf, w.start, w.end);
      const { covered, extra } = consumeAllocation(
        quota,
        pendingOf(m.userId, sid),
      );
      const acc = streamAcc.get(sid);
      if (acc) {
        acc.quotaH += quota;
        acc.coveredH += covered;
        acc.extraH += extra;
      }
      // Service quota is already out of the net capacity; only project quota
      // and any excess count as occupied.
      occupied += (s.kind === "project" ? quota : 0) + extra;
      extraTotal += extra;
      quotaTotal += quota;
      pendingTotal += pendingOf(m.userId, sid);
    }
    loadExtra += extraTotal;
    loadPending += pendingTotal;
    loadQuota += quotaTotal;
    const netCycleH = day.freeH * sumFactor(pf, cycleStart, cycleEnd);
    const util = utilization(occupied, netCycleH);
    return {
      userId: m.userId,
      ...day,
      segments,
      netCycleH,
      occupiedCycleH: occupied,
      extraCycleH: extraTotal,
      util,
      // Live task load against what was agreed; a day split beyond the
      // jornada is overloadH, reported apart.
      light: trafficLight(
        utilization(pendingTotal, quotaTotal),
        extraTotal > 1e-6,
      ),
    };
  });

  const streams: StreamResult[] = input.streams.map((s) => {
    const acc = streamAcc.get(s.id) ?? { quotaH: 0, coveredH: 0, extraH: 0 };
    const assigned = load.perStreamUser
      .filter((x) => x.streamId === s.id)
      .reduce((a, x) => a + x.hours, 0);
    const unassignedPendingH =
      load.unassigned.find((x) => x.streamId === s.id)?.hours ?? 0;
    const pendingH = assigned + unassignedPendingH;
    const tot = load.totals.find((x) => x.streamId === s.id);
    const latestDue = input.tasks
      .filter((t) => t.streamId === s.id && t.dueDate)
      .map((t) => t.dueDate as string)
      .sort()
      .pop();
    const cycle = streamCycle(
      s,
      { start: cycleStart, end: cycleEnd },
      latestDue ?? null,
    );
    const util = utilization(pendingH, acc.quotaH);
    const light = trafficLight(util);
    return {
      id: s.id,
      hoursPerDay: sum(
        input.allocations
          .filter((a) => a.streamId === s.id)
          .map((a) => a.hoursPerDay),
      ),
      quotaH: acc.quotaH,
      pendingH,
      coveredH: acc.coveredH,
      extraH: acc.extraH,
      unassignedPendingH,
      tasksWithoutEstimate:
        load.withoutEstimate.find((x) => x.streamId === s.id)?.count ?? 0,
      progressPct:
        tot && tot.estimated > 0
          ? Math.round((1 - tot.pending / tot.estimated) * 100)
          : null,
      util,
      cycle,
      light: cycle.late ? "red" : light,
    };
  });

  const byKind: Record<StreamKind, number> = {
    service: 0,
    management: 0,
    project: 0,
  };
  for (const p of people) for (const g of p.segments) byKind[g.kind] += g.hours;
  const netTotal = sum(people.map((p) => p.netCycleH));
  const occTotal = sum(people.map((p) => p.occupiedCycleH));
  const totalsUtil = utilization(occTotal, netTotal);

  const nameOf = (id: string) =>
    input.members.find((m) => m.userId === id)?.name ?? "";
  const pending = buildPendingItems({
    people: people.map((p) => ({
      name: nameOf(p.userId),
      allocationTbc:
        input.members.find((m) => m.userId === p.userId)?.allocationTbc ??
        false,
      segmentCount: p.segments.length,
      overloadH: p.overloadH,
    })),
    streams: input.streams.map((s, i) => {
      const r = streams[i] as StreamResult;
      return {
        name: s.name,
        kind: s.kind,
        hoursPerDay: r.hoursPerDay,
        startDate: s.startDate,
        endDate: s.endDate,
        projectedEnd: s.projectedEnd,
        businessUnits: s.businessUnits,
        tasksWithoutEstimate: r.tasksWithoutEstimate,
        unassignedPendingH: r.unassignedPendingH,
      };
    }),
    clientPending: input.clientPending,
  });

  return {
    cycle: { start: cycleStart, end: cycleEnd, factorDays: cycleFactor },
    people,
    streams,
    totals: {
      capacityH: sum(people.map((p) => p.jornada)),
      reserveH: sum(people.map((p) => p.reserveH)),
      freeH: sum(people.map((p) => Math.max(0, p.freeH - p.projectH))),
      overloadH: sum(people.map((p) => p.overloadH)),
      byKind,
      util: totalsUtil,
      light: trafficLight(
        utilization(loadPending, loadQuota),
        loadExtra > 1e-6,
      ),
    },
    pending,
  };
}
