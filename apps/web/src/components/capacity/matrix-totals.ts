import type { Allocation } from "./types";

const round = (n: number) => Math.round(n * 100) / 100;

export function cellValue(
  allocations: Allocation[],
  streamId: string,
  userId: string,
) {
  return (
    allocations.find((a) => a.streamId === streamId && a.userId === userId)
      ?.hoursPerDay ?? 0
  );
}

/** Hours per day a person has across all streams. */
export function rowTotal(allocations: Allocation[], userId: string) {
  return round(
    allocations
      .filter((a) => a.userId === userId)
      .reduce((sum, a) => sum + a.hoursPerDay, 0),
  );
}

/** Hours per day a stream gets from all people. */
export function columnTotal(allocations: Allocation[], streamId: string) {
  return round(
    allocations
      .filter((a) => a.streamId === streamId)
      .reduce((sum, a) => sum + a.hoursPerDay, 0),
  );
}

export function grandTotal(allocations: Allocation[]) {
  return round(allocations.reduce((sum, a) => sum + a.hoursPerDay, 0));
}

export const formatHours = (n: number) =>
  `${Number.isInteger(round(n)) ? round(n) : round(n).toFixed(2).replace(/0$/, "")}`;
