import type { CalendarEntry } from "./engine/calendar";
import { addDays } from "./engine/dates";

type AbsenceRow = {
  userId: string | null;
  kind: "absence" | "holiday" | "eve";
  startDate: string;
  endDate: string;
  name: string | null;
  factor: number | null;
};

/**
 * Team-wide days as calendar entries. A team-wide "absence" has no factor and
 * no meaning for the calendar, so only holidays and eves are passed on.
 */
export function teamDayEntries(absences: AbsenceRow[]): CalendarEntry[] {
  return absences
    .filter((a) => a.userId === null && a.kind !== "absence")
    .flatMap((a) => {
      const out: CalendarEntry[] = [];
      for (let d = a.startDate; d <= a.endDate; d = addDays(d, 1)) {
        out.push({
          date: d,
          name: a.name ?? "",
          kind: a.kind === "eve" ? "eve" : "holiday",
          factor: a.factor,
        });
      }
      return out;
    });
}
