import type { Light } from "./types";

/**
 * Open estimated hours against hours agreed for the horizon: under 85 % is
 * green, up to 100 % amber, above red. Work with nothing agreed is red.
 */
export function loadLight(pendingH: number, assignedH: number): Light {
  if (assignedH <= 0) return pendingH > 0 ? "red" : "green";
  const ratio = pendingH / assignedH;
  if (ratio > 1) return "red";
  return ratio >= 0.85 ? "amber" : "green";
}
