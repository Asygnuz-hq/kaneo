import { describe, expect, it } from "vite-plus/test";
import { nonWorkingDays } from "../../../apps/api/src/capacity/engine/calendar-days";

describe("nonWorkingDays", () => {
  it("lists weekday holidays and eves, never weekends", () => {
    const days = nonWorkingDays({
      start: "2026-12-01",
      end: "2026-12-31",
      eveFactor: 0.5,
    });
    const byDate = Object.fromEntries(days.map((d) => [d.date, d.factor]));
    expect(byDate["2026-12-08"]).toBe(0); // Inmaculada Concepción
    expect(byDate["2026-12-24"]).toBe(0.5); // Thursday eve
    expect(byDate["2026-12-31"]).toBe(0.5);
    expect(byDate["2026-12-05"]).toBeUndefined(); // Saturday
  });

  it("includes team-wide extras", () => {
    const days = nonWorkingDays({
      start: "2026-03-02",
      end: "2026-03-06",
      eveFactor: 0.5,
      extras: [{ date: "2026-03-04", name: "Cierre", kind: "holiday" }],
    });
    expect(days).toEqual([
      { date: "2026-03-04", name: "Cierre", code: null, factor: 0 },
    ]);
  });

  it("carries a stable code for built-in holidays", () => {
    const days = nonWorkingDays({
      start: "2026-12-21",
      end: "2026-12-25",
      eveFactor: 0.5,
    });
    expect(days.map((d) => d.code)).toEqual(["christmas_eve", "christmas"]);
  });
});
