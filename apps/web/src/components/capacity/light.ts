import type { Light } from "./types";

export const LIGHT_BADGE = {
  green: "success",
  amber: "warning",
  red: "error",
} as const satisfies Record<Light, string>;

export const KIND_COLOR = {
  service: "#2563eb",
  management: "#7c3aed",
  project: "#059669",
} as const;

const PALETTE = [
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
  color ?? PALETTE[index % PALETTE.length];
