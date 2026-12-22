import { buildCalendar, type CalendarEntry } from "./calendar";
import { eachDay, isWeekend } from "./dates";

export type CalendarDay = {
  date: string;
  name: string;
  /** Working-day weight: 0 on a holiday, the eve factor on an eve. */
  factor: number;
};

/** Weekdays of the cycle that do not count in full (holidays and eves). */
export function nonWorkingDays(opts: {
  start: string;
  end: string;
  eveFactor: number;
  extras?: CalendarEntry[];
}): CalendarDay[] {
  const cal = buildCalendar(opts);
  const out: CalendarDay[] = [];
  for (const date of eachDay(opts.start, opts.end)) {
    if (isWeekend(date)) continue;
    const factor = cal.factor(date);
    if (factor < 1) {
      out.push({ date, name: cal.holidayName(date) ?? "", factor });
    }
  }
  return out;
}
