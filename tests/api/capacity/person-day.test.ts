import { describe, expect, it } from "vite-plus/test";
import { personDay } from "../../../apps/api/src/capacity/engine/person-day";

const base = { jornada: 8, reservePct: 20, noReserve: false };

describe("personDay", () => {
  it("reserves a percentage and leaves the rest free", () => {
    const d = personDay({ ...base, allocations: [] });
    expect(d.reserveH).toBeCloseTo(1.6);
    expect(d.freeH).toBeCloseTo(6.4);
    expect(d.unassignedH).toBeCloseTo(6.4);
  });

  it("skips the reserve for noReserve people", () => {
    const d = personDay({ ...base, noReserve: true, allocations: [] });
    expect(d.reserveH).toBe(0);
    expect(d.freeH).toBe(8);
  });

  it("takes services and management before projects", () => {
    const d = personDay({
      ...base,
      allocations: [
        { streamId: "a", kind: "service", hours: 2 },
        { streamId: "b", kind: "management", hours: 1 },
        { streamId: "c", kind: "project", hours: 3 },
      ],
    });
    expect(d.supportH).toBe(3);
    expect(d.projectH).toBe(3);
    expect(d.freeH).toBeCloseTo(3.4);
    expect(d.unassignedH).toBeCloseTo(0.4);
    expect(d.overloadH).toBe(0);
  });

  it("caps services at what the reserve leaves and reports the overload", () => {
    const d = personDay({
      ...base,
      allocations: [
        { streamId: "a", kind: "service", hours: 7 },
        { streamId: "c", kind: "project", hours: 1 },
      ],
    });
    expect(d.supportH).toBeCloseTo(6.4);
    expect(d.freeH).toBe(0);
    expect(d.overloadH).toBeCloseTo(7 + 1 + 1.6 - 8);
  });

  it("never returns negative hours for a zero jornada", () => {
    const d = personDay({ ...base, jornada: 0, allocations: [] });
    expect(d.freeH).toBe(0);
    expect(d.reserveH).toBe(0);
  });
});
