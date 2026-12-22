import { addDays, eachDay, isWeekend, parseIso, toIso } from "./dates";

export type CalendarEntry = {
  date: string;
  name: string;
  /** Stable key of a built-in holiday, so the UI can translate its name. */
  code?: string;
  kind: "holiday" | "eve";
  // Only for kind "eve"; falls back to the account's eve factor.
  factor?: number | null;
};

/** Easter Sunday (anonymous Gregorian / Meeus algorithm), as an ISO date. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toIso(new Date(Date.UTC(year, month - 1, day)));
}

const utc = (year: number, month: number, day: number) =>
  toIso(new Date(Date.UTC(year, month - 1, day)));

// Ley Emiliani: the holiday moves to the following Monday (stays if Monday).
const toMonday = (iso: string) => {
  const dow = parseIso(iso).getUTCDay();
  return addDays(iso, (8 - dow) % 7);
};

const CODE: Record<string, string> = {
  "Año Nuevo": "new_year",
  "Día de los Reyes Magos": "epiphany",
  "Día de San José": "st_joseph",
  "Jueves Santo": "holy_thursday",
  "Viernes Santo": "good_friday",
  "Día del Trabajo": "labour_day",
  "Ascensión del Señor": "ascension",
  "Corpus Christi": "corpus_christi",
  "Sagrado Corazón de Jesús": "sacred_heart",
  "San Pedro y San Pablo": "st_peter_paul",
  "Día de la Independencia": "independence",
  "Batalla de Boyacá": "boyaca",
  "Asunción de la Virgen": "assumption",
  "Día de la Raza": "columbus",
  "Día de Todos los Santos": "all_saints",
  "Independencia de Cartagena": "cartagena",
  "Inmaculada Concepción": "immaculate",
  Navidad: "christmas",
  "Víspera de Navidad": "christmas_eve",
  "Fin de año": "new_years_eve",
};

/**
 * Official Colombian holidays (Ley 51 de 1983) plus the "eve" days of
 * 24 and 31 December when they fall on a working day.
 */
export function colombiaHolidays(year: number): CalendarEntry[] {
  const out: CalendarEntry[] = [];
  const holiday = (date: string, name: string) =>
    out.push({ date, name, code: CODE[name], kind: "holiday" });
  const fixed = (m: number, d: number, name: string) =>
    holiday(utc(year, m, d), name);
  const moved = (m: number, d: number, name: string) =>
    holiday(toMonday(utc(year, m, d)), name);
  const easter = easterSunday(year);
  const fromEaster = (offset: number, name: string) =>
    holiday(addDays(easter, offset), name);

  fixed(1, 1, "Año Nuevo");
  moved(1, 6, "Día de los Reyes Magos");
  moved(3, 19, "Día de San José");
  fromEaster(-3, "Jueves Santo");
  fromEaster(-2, "Viernes Santo");
  fixed(5, 1, "Día del Trabajo");
  fromEaster(43, "Ascensión del Señor");
  fromEaster(64, "Corpus Christi");
  fromEaster(71, "Sagrado Corazón de Jesús");
  moved(6, 29, "San Pedro y San Pablo");
  fixed(7, 20, "Día de la Independencia");
  fixed(8, 7, "Batalla de Boyacá");
  moved(8, 15, "Asunción de la Virgen");
  moved(10, 12, "Día de la Raza");
  moved(11, 1, "Día de Todos los Santos");
  moved(11, 11, "Independencia de Cartagena");
  fixed(12, 8, "Inmaculada Concepción");
  fixed(12, 25, "Navidad");
  for (const [m, d, name] of [
    [12, 24, "Víspera de Navidad"],
    [12, 31, "Fin de año"],
  ] as const) {
    const date = utc(year, m, d);
    if (!isWeekend(date))
      out.push({ date, name, code: CODE[name], kind: "eve" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export type Calendar = {
  /** Working-day weight: 0 weekend/holiday, eve factor on eves, else 1. */
  factor: (iso: string) => number;
  holidayName: (iso: string) => string | null;
  holidayCode: (iso: string) => string | null;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Calendar for a date range. Colombian holidays are computed; `extras`
 * (team-wide workspace_absence rows) add or override entries.
 */
export function buildCalendar(opts: {
  start: string;
  end: string;
  eveFactor: number;
  extras?: CalendarEntry[];
}): Calendar {
  const eveFactor = clamp01(opts.eveFactor);
  const byDate = new Map<string, CalendarEntry>();
  const y0 = Number(opts.start.slice(0, 4));
  const y1 = Number(opts.end.slice(0, 4));
  for (let y = y0; y <= y1; y++) {
    for (const e of colombiaHolidays(y)) byDate.set(e.date, e);
  }
  for (const e of opts.extras ?? []) byDate.set(e.date, e);
  return {
    factor: (iso) => {
      if (isWeekend(iso)) return 0;
      const e = byDate.get(iso);
      if (!e) return 1;
      if (e.kind === "holiday") return 0;
      return clamp01(e.factor ?? eveFactor);
    },
    holidayName: (iso) => byDate.get(iso)?.name ?? null,
    holidayCode: (iso) => byDate.get(iso)?.code ?? null,
  };
}

export type DayFactor = (iso: string) => number;

/** Sum of day factors over [start, end] inclusive; 0 if the range is inverted. */
export function sumFactor(factor: DayFactor, start: string, end: string) {
  let total = 0;
  for (const d of eachDay(start, end)) total += factor(d);
  return total;
}

/** A person's day factor: the calendar, but 0 on their own absence days. */
export function withAbsences(
  factor: DayFactor,
  absences: { start: string; end: string }[],
): DayFactor {
  if (absences.length === 0) return factor;
  return (iso) =>
    absences.some((a) => iso >= a.start && iso <= a.end) ? 0 : factor(iso);
}
