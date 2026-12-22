// Calendar dates as "YYYY-MM-DD" strings, computed in UTC so results never
// depend on the server's time zone.
const DAY_MS = 86_400_000;

export const parseIso = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

export const toIso = (d: Date): string => d.toISOString().slice(0, 10);

export const addDays = (iso: string, n: number): string =>
  toIso(new Date(parseIso(iso).getTime() + n * DAY_MS));

export const diffDays = (from: string, to: string): number =>
  Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / DAY_MS);

export const isWeekend = (iso: string): boolean => {
  const dow = parseIso(iso).getUTCDay();
  return dow === 0 || dow === 6;
};

export function* eachDay(start: string, end: string): Generator<string> {
  for (let d = start; d <= end; d = addDays(d, 1)) yield d;
}
