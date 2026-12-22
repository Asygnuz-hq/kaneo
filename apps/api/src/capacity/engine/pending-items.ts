import type { StreamKind } from "./types";

export type PendingCode =
  | "provisional_allocation"
  | "over_allocated"
  | "capacity_to_confirm"
  | "stream_without_people"
  | "missing_dates"
  | "partial_dates"
  | "missing_unit"
  | "manual"
  | "tasks_without_estimate"
  | "tasks_unassigned";

export type PendingItem = {
  code: PendingCode;
  /** "client" items may be shown to the client; "internal" never. */
  audience: "client" | "internal";
  /** Person or stream names (or the free text of a manual item). */
  subjects: string[];
  hours?: number;
};

const names = (xs: { name: string }[]) => xs.map((x) => x.name);

/** Automatic "what is still to confirm" items, plus the account's own text. */
export function buildPendingItems(input: {
  people: {
    name: string;
    allocationTbc: boolean;
    segmentCount: number;
    overloadH: number;
  }[];
  streams: {
    name: string;
    kind: StreamKind;
    hoursPerDay: number;
    startDate: string | null;
    endDate: string | null;
    projectedEnd: string | null;
    businessUnits: string[];
    tasksWithoutEstimate: number;
    unassignedPendingH: number;
  }[];
  clientPending: string | null;
}): PendingItem[] {
  const out: PendingItem[] = [];
  const client = (code: PendingCode, subjects: string[], hours?: number) =>
    out.push({ code, audience: "client", subjects, hours });

  const prov = input.people.filter(
    (p) => p.allocationTbc && p.segmentCount > 0,
  );
  for (const p of prov) client("provisional_allocation", [p.name]);
  // Names of over-allocated people stay internal; the client only hears that
  // the split is being confirmed.
  const over = input.people.filter((p) => p.overloadH > 0.05);
  for (const p of over) {
    out.push({
      code: "over_allocated",
      audience: "internal",
      subjects: [p.name],
      hours: p.overloadH,
    });
  }
  if (over.length) client("capacity_to_confirm", []);
  const empty = input.streams.filter((s) => s.hoursPerDay <= 0.005);
  for (const s of empty) client("stream_without_people", [s.name]);

  const projects = input.streams.filter((s) => s.kind === "project");
  const noDates = projects.filter((s) => !s.startDate && !s.endDate);
  if (noDates.length) client("missing_dates", names(noDates));
  const partial = projects.filter(
    (s) => !!s.startDate !== !!s.endDate && !(s.startDate && s.projectedEnd),
  );
  if (partial.length) client("partial_dates", names(partial));
  const noUnit = input.streams.filter(
    (s) => s.businessUnits.length === 0 && s.hoursPerDay > 0.005,
  );
  if (noUnit.length) client("missing_unit", names(noUnit));

  for (const line of (input.clientPending ?? "").split(/\n+/)) {
    if (line.trim()) client("manual", [line.trim()]);
  }
  for (const s of input.streams) {
    if (s.tasksWithoutEstimate > 0) {
      out.push({
        code: "tasks_without_estimate",
        audience: "internal",
        subjects: [s.name],
        hours: s.tasksWithoutEstimate,
      });
    }
    if (s.unassignedPendingH > 0) {
      out.push({
        code: "tasks_unassigned",
        audience: "internal",
        subjects: [s.name],
        hours: s.unassignedPendingH,
      });
    }
  }
  return out;
}
