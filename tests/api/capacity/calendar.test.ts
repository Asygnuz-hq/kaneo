import { describe, expect, it } from "vite-plus/test";
import {
  buildCalendar,
  colombiaHolidays,
  easterSunday,
  sumFactor,
  withAbsences,
} from "../../../apps/api/src/capacity/engine/calendar";

describe("easterSunday", () => {
  it("matches known dates", () => {
    expect(easterSunday(2024)).toBe("2024-03-31");
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2026)).toBe("2026-04-05");
  });
});

describe("colombiaHolidays", () => {
  it("applies Ley Emiliani and Easter offsets for 2026", () => {
    const h = colombiaHolidays(2026).filter((e) => e.kind === "holiday");
    expect(h.map((e) => e.date)).toEqual([
      "2026-01-01",
      "2026-01-12",
      "2026-03-23",
      "2026-04-02",
      "2026-04-03",
      "2026-05-01",
      "2026-05-18",
      "2026-06-08",
      "2026-06-15",
      "2026-06-29",
      "2026-07-20",
      "2026-08-07",
      "2026-08-17",
      "2026-10-12",
      "2026-11-02",
      "2026-11-16",
      "2026-12-08",
      "2026-12-25",
    ]);
  });

  it("adds Dec 24 and 31 as eves only on working days", () => {
    const eves2026 = colombiaHolidays(2026).filter((e) => e.kind === "eve");
    expect(eves2026.map((e) => e.date)).toEqual(["2026-12-24", "2026-12-31"]);
    expect(
      colombiaHolidays(2027)
        .filter((e) => e.kind === "eve")
        .map((e) => e.date),
    ).toEqual(["2027-12-24", "2027-12-31"]);
    // In 2028 both days fall on a Sunday.
    expect(colombiaHolidays(2028).filter((e) => e.kind === "eve")).toEqual([]);
  });
});

describe("buildCalendar", () => {
  const cal = buildCalendar({
    start: "2026-12-01",
    end: "2026-12-31",
    eveFactor: 0.5,
  });

  it("weights weekends, holidays, eves and normal days", () => {
    expect(cal.factor("2026-12-05")).toBe(0); // Saturday
    expect(cal.factor("2026-12-08")).toBe(0); // holiday
    expect(cal.factor("2026-12-24")).toBe(0.5); // eve
    expect(cal.factor("2026-12-10")).toBe(1);
    expect(cal.holidayName("2026-12-25")).toBe("Navidad");
  });

  it("sums a cycle", () => {
    // Dec 2026: 23 weekdays - Dec 8, Dec 25 = 21, eves 24 and 31 count half.
    expect(sumFactor(cal.factor, "2026-12-01", "2026-12-31")).toBe(20);
  });

  it("lets team-wide extras override and eves take their own factor", () => {
    const c = buildCalendar({
      start: "2026-12-01",
      end: "2026-12-31",
      eveFactor: 0.5,
      extras: [
        { date: "2026-12-10", name: "Cierre", kind: "holiday" },
        { date: "2026-12-11", name: "Medio día", kind: "eve", factor: 0.25 },
      ],
    });
    expect(c.factor("2026-12-10")).toBe(0);
    expect(c.factor("2026-12-11")).toBe(0.25);
  });

  it("zeroes a person's own absence days", () => {
    const f = withAbsences(cal.factor, [
      { start: "2026-12-14", end: "2026-12-16" },
    ]);
    expect(f("2026-12-15")).toBe(0);
    expect(f("2026-12-17")).toBe(1);
    expect(sumFactor(f, "2026-12-14", "2026-12-18")).toBe(2);
  });
});
