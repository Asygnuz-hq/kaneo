import { formatDateMedium } from "@/lib/format";

/** An ISO calendar day (YYYY-MM-DD) as Kaneo shows dates; `tbd` when unset. */
export function formatDay(value: string | null | undefined, tbd: string) {
  if (!value) return tbd;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return value;
  return formatDateMedium(new Date(y, m - 1, d));
}
