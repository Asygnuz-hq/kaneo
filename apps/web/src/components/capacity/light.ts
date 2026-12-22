import type { Light } from "./types";

export const LIGHT_BADGE = {
  green: "success",
  amber: "warning",
  red: "error",
} as const satisfies Record<Light, string>;

/**
 * One color per kind of hours, used by the team day, the per-person bars and
 * the client view alike. A stream's own color is only an accent in lists.
 */
export const KIND_COLOR = {
  service: "#2563eb",
  management: "#7c3aed",
  project: "#059669",
} as const;
export const RESERVE_COLOR = "#94a3b8";
export const FREE_COLOR = "#e2e8f0";
/** Business-unit bars mix kinds, so they use a neutral color. */
export const UNIT_COLOR = "#64748b";

export const STREAM_PALETTE = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#65a30d",
  "#dc2626",
];

export const streamColor = (color: string | null, index: number) =>
  color ?? STREAM_PALETTE[index % STREAM_PALETTE.length];
