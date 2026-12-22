import type { Light, StreamKind } from "./types";

export const LIGHT_BADGE = {
  green: "success",
  amber: "warning",
  red: "error",
} as const satisfies Record<Light, string>;

/**
 * One color per kind of hours, used by the team day, the per-person bars and
 * the client view alike, and each stream wears the color of its kind.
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

/** A stream always takes the color of its kind: one color system everywhere. */
export const streamColor = (kind: StreamKind) => KIND_COLOR[kind];
