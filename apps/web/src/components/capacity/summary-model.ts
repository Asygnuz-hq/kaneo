import type { AccountStream, PersonResult, StreamResult } from "./types";

export type UnitHours = {
  scope: "exclusive" | "shared" | "none";
  unit: string | null;
  hours: number;
};

/** Hours per day by business unit: exclusive units, shared streams, no unit. */
export function unitHours(
  streams: AccountStream[],
  results: StreamResult[],
): UnitHours[] {
  const hoursOf = new Map(results.map((r) => [r.id, r.hoursPerDay]));
  const groups = new Map<string, UnitHours>();
  for (const s of streams) {
    const scope =
      s.businessUnits.length > 1
        ? "shared"
        : s.businessUnits.length === 1
          ? "exclusive"
          : "none";
    const unit = scope === "exclusive" ? (s.businessUnits[0] ?? null) : null;
    const key = `${scope}:${unit ?? ""}`;
    const group = groups.get(key) ?? { scope, unit, hours: 0 };
    group.hours += hoursOf.get(s.id) ?? 0;
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** The widest day on the team: what a full person bar represents. */
export function barScale(people: PersonResult[]) {
  return Math.max(
    1,
    ...people.map((p) => Math.max(p.jornada, p.assignedH + p.reserveH)),
  );
}

export const UTILIZATION_CAP = 2;

/** Utilization as a percentage; anything past 200 % reads ">200%" so one odd cycle does not dominate. */
export function utilizationLabel(util: number | null) {
  if (util === null || !Number.isFinite(util)) return "-";
  return util > UTILIZATION_CAP
    ? `>${UTILIZATION_CAP * 100}%`
    : `${Math.round(util * 100)}%`;
}
