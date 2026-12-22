import type { Light } from "./types";

/**
 * <85 % green, 85-100 % amber, >100 % red. A backlog that does not fit is
 * red regardless of the ratio; no demand at all is green.
 */
export function trafficLight(
  util: number | null,
  backlogDoesNotFit = false,
): Light {
  if (backlogDoesNotFit) return "red";
  if (util === null || Number.isNaN(util)) return "green";
  if (util > 1) return "red";
  if (util >= 0.85) return "amber";
  return "green";
}

/** used / available; Infinity when there is demand and no supply, null when neither. */
export function utilization(used: number, available: number): number | null {
  if (available > 1e-9) return used / available;
  return used > 1e-9 ? Number.POSITIVE_INFINITY : null;
}
