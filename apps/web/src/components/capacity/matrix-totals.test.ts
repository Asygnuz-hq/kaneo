import { describe, expect, it } from "vite-plus/test";
import { columnTotal, grandTotal, rowTotal } from "./matrix-totals";
import { barScale, unitHours, utilizationLabel } from "./summary-model";
import type { AccountStream, PersonResult, StreamResult } from "./types";

const allocations = [
  { streamId: "s1", userId: "u1", hoursPerDay: 2.5 },
  { streamId: "s2", userId: "u1", hoursPerDay: 1.25 },
  { streamId: "s1", userId: "u2", hoursPerDay: 4 },
];

describe("matrix totals", () => {
  it("adds rows, columns and the grand total", () => {
    expect(rowTotal(allocations, "u1")).toBe(3.75);
    expect(rowTotal(allocations, "u3")).toBe(0);
    expect(columnTotal(allocations, "s1")).toBe(6.5);
    expect(grandTotal(allocations)).toBe(7.75);
  });

  it("does not leak float noise", () => {
    const noisy = [0.1, 0.2].map((h, i) => ({
      streamId: `s${i}`,
      userId: "u",
      hoursPerDay: h,
    }));
    expect(rowTotal(noisy, "u")).toBe(0.3);
  });
});

const stream = (id: string, businessUnits: string[]) =>
  ({ id, businessUnits }) as AccountStream;

describe("unitHours", () => {
  it("groups exclusive, shared and unitless streams", () => {
    const streams = [
      stream("a", ["Retail"]),
      stream("b", ["Retail"]),
      stream("c", ["Retail", "Bank"]),
      stream("d", []),
    ];
    const results = [
      { id: "a", hoursPerDay: 2 },
      { id: "b", hoursPerDay: 1 },
      { id: "c", hoursPerDay: 3 },
      { id: "d", hoursPerDay: 0.5 },
    ] as StreamResult[];
    expect(unitHours(streams, results)).toEqual([
      { scope: "exclusive", unit: "Retail", hours: 3 },
      { scope: "shared", unit: null, hours: 3 },
      { scope: "none", unit: null, hours: 0.5 },
    ]);
  });
});

describe("barScale", () => {
  it("is the widest day, never below one hour", () => {
    const person = (jornada: number, assignedH: number, reserveH: number) =>
      ({ jornada, assignedH, reserveH }) as PersonResult;
    expect(barScale([person(6, 5, 2), person(8, 4, 1)])).toBe(8);
    expect(barScale([person(6, 5, 2)])).toBe(7);
    expect(barScale([])).toBe(1);
  });
});

describe("utilizationLabel", () => {
  it("caps big numbers and handles empty", () => {
    expect(utilizationLabel(0.834)).toBe("83%");
    expect(utilizationLabel(2)).toBe("200%");
    expect(utilizationLabel(5.83)).toBe(">200%");
    expect(utilizationLabel(null)).toBe("-");
  });
});
