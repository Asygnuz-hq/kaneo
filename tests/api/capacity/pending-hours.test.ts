import { describe, expect, it } from "vite-plus/test";
import { consumeAllocation } from "../../../apps/api/src/capacity/engine/no-double-count";
import {
  aggregatePending,
  pendingHours,
  progressFromColumn,
} from "../../../apps/api/src/capacity/engine/pending-hours";
import { streamCycle } from "../../../apps/api/src/capacity/engine/stream-cycle";
import {
  trafficLight,
  utilization,
} from "../../../apps/api/src/capacity/engine/traffic-light";

describe("progressFromColumn", () => {
  it("is 0 on the first column, 1 on a final one, linear between", () => {
    expect(progressFromColumn({ index: 0, count: 4, isFinal: false })).toBe(0);
    expect(
      progressFromColumn({ index: 1, count: 4, isFinal: false }),
    ).toBeCloseTo(1 / 3);
    expect(progressFromColumn({ index: 3, count: 4, isFinal: true })).toBe(1);
    expect(progressFromColumn({ index: 0, count: 1, isFinal: false })).toBe(0);
  });
});

describe("pending hours", () => {
  it("is estimate x (1 - progress), clamped", () => {
    expect(pendingHours(10, 0.25)).toBe(7.5);
    expect(pendingHours(10, 2)).toBe(0);
    expect(pendingHours(null, 0)).toBe(0);
  });

  it("splits a two-assignee task evenly and tracks gaps", () => {
    const load = aggregatePending([
      {
        streamId: "s",
        estimatedHours: 10,
        progress: 0,
        assigneeIds: ["a", "b"],
      },
      {
        streamId: "s",
        estimatedHours: 4,
        progress: 0.5,
        assigneeIds: ["a", "a"],
      },
      { streamId: "s", estimatedHours: 6, progress: 0, assigneeIds: [] },
      { streamId: "s", estimatedHours: null, progress: 0, assigneeIds: ["a"] },
    ]);
    const h = (u: string) =>
      load.perStreamUser.find((x) => x.userId === u)?.hours;
    expect(h("a")).toBeCloseTo(7);
    expect(h("b")).toBeCloseTo(5);
    expect(load.unassigned).toEqual([{ streamId: "s", hours: 6 }]);
    expect(load.withoutEstimate).toEqual([{ streamId: "s", count: 1 }]);
    expect(load.totals[0].estimated).toBe(20);
    expect(load.totals[0].pending).toBeCloseTo(18);
  });
});

describe("consumeAllocation", () => {
  it("consumes the assigned hours first and only the excess is extra", () => {
    expect(consumeAllocation(10, 4)).toEqual({
      covered: 4,
      extra: 0,
      spare: 6,
    });
    expect(consumeAllocation(10, 14)).toEqual({
      covered: 10,
      extra: 4,
      spare: 0,
    });
    expect(consumeAllocation(0, 3)).toEqual({ covered: 0, extra: 3, spare: 0 });
  });
});

describe("trafficLight", () => {
  it("uses 85 and 100 as thresholds", () => {
    expect(trafficLight(0.84)).toBe("green");
    expect(trafficLight(0.85)).toBe("amber");
    expect(trafficLight(1)).toBe("amber");
    expect(trafficLight(1.01)).toBe("red");
    expect(trafficLight(null)).toBe("green");
    expect(trafficLight(0.1, true)).toBe("red");
  });

  it("utilization is infinite with demand and no supply", () => {
    expect(utilization(5, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(utilization(0, 0)).toBeNull();
    expect(utilization(5, 10)).toBe(0.5);
    expect(trafficLight(utilization(5, 0))).toBe("red");
  });
});

describe("streamCycle", () => {
  const cycle = { start: "2026-12-01", end: "2026-12-31" };
  it("falls back to the general cycle without own dates", () => {
    const c = streamCycle(
      { startDate: null, endDate: null, projectedEnd: null },
      cycle,
      null,
    );
    expect(c).toMatchObject({ ...cycle, ownDates: false, late: false });
  });

  it("is late when the projection passes the stream end", () => {
    const c = streamCycle(
      {
        startDate: "2026-12-01",
        endDate: "2026-12-15",
        projectedEnd: "2026-12-20",
      },
      cycle,
      null,
    );
    expect(c.late).toBe(true);
    expect(c.lateDays).toBe(5);
  });

  it("uses the latest open due date when nothing is projected", () => {
    const c = streamCycle(
      { startDate: null, endDate: null, projectedEnd: null },
      cycle,
      "2027-01-10",
    );
    expect(c.late).toBe(true);
  });
});
