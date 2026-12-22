import type { AccountInput, AccountResult } from "./compute-account";
import type { PendingCode } from "./pending-items";
import type { StreamKind } from "./types";

export type ClientCapacityView = {
  name: string;
  clientLabel: string | null;
  cycle: { start: string; end: string };
  /** People and streams are referred to by position, never by id. */
  people: {
    name: string;
    roleLabel: string | null;
    hoursEstimated: boolean;
    allocationProvisional: boolean;
    /** Hours per day agreed with the account. */
    dayH: number;
    reserveH: number;
    assignedH: number;
    freeH: number;
    overH: number;
    segments: { stream: number; kind: StreamKind; hours: number }[];
  }[];
  streams: {
    name: string;
    kind: StreamKind;
    businessUnits: string[];
    apps: string | null;
    startDate: string | null;
    endDate: string | null;
    projectedEnd: string | null;
    projectedEndNote: string | null;
    color: string | null;
    hoursPerDay: number;
    team: { person: number; hours: number }[];
    progressPct: number | null;
    late: boolean;
  }[];
  byKind: Record<StreamKind, number>;
  unitGroups: {
    scope: "exclusive" | "shared" | "none";
    unit: string | null;
    hoursPerDay: number;
    streams: number[];
  }[];
  /** Milestone tasks of the linked projects: title and date only. */
  milestones: { stream: number; title: string; date: string }[];
  totals: { dayH: number; reserveH: number; freeH: number; overH: number };
  pending: { code: PendingCode; subjects: string[]; hours?: number }[];
};

/**
 * The only door to the client. Every field is copied by name from the
 * internal model; never spread it, so new internal fields stay private.
 * Rates, notes, real hours, emails and user ids are deliberately absent.
 */
export function toClientCapacityView(
  input: AccountInput,
  result: AccountResult,
): ClientCapacityView {
  const personRes = new Map(result.people.map((p) => [p.userId, p]));
  const streamRes = new Map(result.streams.map((s) => [s.id, s]));
  const order = input.members
    .flatMap((m) => {
      const p = personRes.get(m.userId);
      return p ? [{ m, p }] : [];
    })
    .sort((a, b) => b.p.jornada - a.p.jornada);
  const personIdx = new Map(order.map((x, i) => [x.m.userId, i]));
  const streamIdx = new Map(input.streams.map((s, i) => [s.id, i]));

  const streams = input.streams.flatMap((s) => {
    const r = streamRes.get(s.id);
    if (!r) return [];
    return [
      {
        name: s.name,
        kind: s.kind,
        businessUnits: [...s.businessUnits],
        apps: s.apps,
        startDate: s.startDate,
        endDate: s.endDate,
        projectedEnd: s.projectedEnd,
        projectedEndNote: s.projectedEndNote,
        color: s.color,
        hoursPerDay: r.hoursPerDay,
        team: input.allocations
          .filter((a) => a.streamId === s.id && personIdx.has(a.userId))
          .map((a) => ({
            person: personIdx.get(a.userId) as number,
            hours: a.hoursPerDay,
          }))
          .sort((a, b) => a.person - b.person),
        progressPct: r.progressPct,
        late: r.cycle.late,
      },
    ];
  });

  type UnitGroup = ClientCapacityView["unitGroups"][number];
  const groups = new Map<string, UnitGroup>();
  streams.forEach((s, i) => {
    const scope =
      s.businessUnits.length > 1
        ? "shared"
        : s.businessUnits.length === 1
          ? "exclusive"
          : "none";
    const unit = scope === "exclusive" ? (s.businessUnits[0] ?? null) : null;
    const key = `${scope}:${unit ?? ""}`;
    const g: UnitGroup = groups.get(key) ?? {
      scope,
      unit,
      hoursPerDay: 0,
      streams: [],
    };
    g.hoursPerDay += s.hoursPerDay;
    g.streams.push(i);
    groups.set(key, g);
  });

  return {
    name: input.name,
    clientLabel: input.clientLabel,
    cycle: { start: result.cycle.start, end: result.cycle.end },
    people: order.map(({ m, p }) => ({
      name: m.name,
      roleLabel: m.roleLabel,
      hoursEstimated: m.hoursTbc,
      allocationProvisional: m.allocationTbc,
      dayH: p.jornada,
      reserveH: p.reserveH,
      assignedH: p.assignedH,
      freeH: Math.max(0, p.freeH - p.projectH),
      overH: p.overloadH,
      segments: p.segments
        .filter((g) => streamIdx.has(g.streamId))
        .map((g) => ({
          stream: streamIdx.get(g.streamId) as number,
          kind: g.kind,
          hours: g.hours,
        })),
    })),
    streams,
    byKind: {
      service: result.totals.byKind.service,
      management: result.totals.byKind.management,
      project: result.totals.byKind.project,
    },
    unitGroups: [...groups.values()],
    milestones: (input.milestones ?? []).flatMap((m) => {
      const stream = streamIdx.get(m.streamId);
      return stream === undefined
        ? []
        : [{ stream, title: m.title, date: m.date }];
    }),
    totals: {
      dayH: result.totals.capacityH,
      reserveH: result.totals.reserveH,
      freeH: result.totals.freeH,
      overH: result.totals.overloadH,
    },
    pending: result.pending
      .filter((p) => p.audience === "client")
      .map((p) => ({
        code: p.code,
        subjects: [...p.subjects],
        ...(p.hours === undefined ? {} : { hours: p.hours }),
      })),
  };
}
