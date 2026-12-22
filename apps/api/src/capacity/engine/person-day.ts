import type { StreamKind } from "./types";

export type DayAllocation = {
  streamId: string;
  kind: StreamKind;
  hours: number;
};

export type PersonDay = {
  jornada: number;
  reserveH: number;
  /** Service and management hours that fit after the reserve. */
  supportH: number;
  projectH: number;
  assignedH: number;
  /** Hours left for projects once reserve and services are taken. */
  freeH: number;
  /** Assigned + reserve beyond the jornada. */
  overloadH: number;
  /** freeH not yet assigned to any project (negative when over-assigned). */
  unassignedH: number;
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * One working day of one person: reserve only applies if the person is not
 * flagged noReserve; services (and management) are capped to what is left
 * after the reserve; the rest is free for projects.
 */
export function personDay(input: {
  jornada: number;
  reservePct: number;
  noReserve: boolean;
  allocations: DayAllocation[];
}): PersonDay {
  const jornada = Math.max(0, input.jornada);
  const rate = input.noReserve
    ? 0
    : Math.min(1, Math.max(0, input.reservePct / 100));
  const reserveH = jornada * rate;
  const svcH = sum(
    input.allocations.filter((a) => a.kind !== "project").map((a) => a.hours),
  );
  const projectH = sum(
    input.allocations.filter((a) => a.kind === "project").map((a) => a.hours),
  );
  const supportH = Math.min(svcH, Math.max(0, jornada - reserveH));
  const freeH = Math.max(0, jornada - reserveH - supportH);
  const assignedH = svcH + projectH;
  return {
    jornada,
    reserveH,
    supportH,
    projectH,
    assignedH,
    freeH,
    overloadH: Math.max(0, assignedH + reserveH - jornada),
    unassignedH: freeH - projectH,
  };
}
