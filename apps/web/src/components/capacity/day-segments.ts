import type { TFunction } from "i18next";
import { FREE_COLOR, KIND_COLOR, RESERVE_COLOR } from "./light";
import type { StreamKind } from "./types";
import type { BarSegment } from "./usage-bar";

const KINDS: StreamKind[] = ["service", "management", "project"];

/** Team day split by kind of hours, then reserve and free: one color each. */
export function teamDaySegments(
  t: TFunction,
  byKind: Record<StreamKind, number>,
  reserveH: number,
  freeH: number,
): BarSegment[] {
  return [
    ...KINDS.map((k) => ({
      key: k,
      hours: byKind[k],
      color: KIND_COLOR[k],
      label: t(`capacity:kind.${k}`),
    })),
    {
      key: "reserve",
      hours: reserveH,
      color: RESERVE_COLOR,
      label: t("capacity:summary.reserve"),
    },
    {
      key: "free",
      hours: freeH,
      color: FREE_COLOR,
      label: t("capacity:summary.free"),
    },
  ];
}
