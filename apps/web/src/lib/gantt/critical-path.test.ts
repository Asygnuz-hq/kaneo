import { describe, expect, it } from "vite-plus/test";
import { computeCriticalPath } from "./critical-path";

const task = (id: string, end: string) => ({
  id,
  scheduleEnd: new Date(`${end}T00:00:00Z`),
});

describe("computeCriticalPath", () => {
  it("marks the chain that determines the latest finish", () => {
    const result = computeCriticalPath(
      [
        task("a", "2026-01-05"),
        task("b", "2026-01-10"),
        task("c", "2026-01-20"),
        task("d", "2026-01-08"),
      ],
      [
        { id: "e1", sourceTaskId: "a", targetTaskId: "b" },
        { id: "e2", sourceTaskId: "b", targetTaskId: "c" },
        { id: "e3", sourceTaskId: "a", targetTaskId: "d" },
      ],
    );
    expect([...result.criticalTaskIds].sort()).toEqual(["a", "b", "c"]);
    expect([...result.criticalEdgeIds].sort()).toEqual(["e1", "e2"]);
  });

  it("returns nothing without dependencies", () => {
    expect(
      computeCriticalPath([task("a", "2026-01-05")], []).criticalTaskIds.size,
    ).toBe(0);
  });

  it("does not loop on a cycle", () => {
    const result = computeCriticalPath(
      [
        task("a", "2026-01-05"),
        task("b", "2026-01-06"),
        task("c", "2026-01-07"),
      ],
      [
        { id: "e1", sourceTaskId: "a", targetTaskId: "b" },
        { id: "e2", sourceTaskId: "b", targetTaskId: "a" },
        { id: "e3", sourceTaskId: "c", targetTaskId: "a" },
      ],
    );
    expect(result.criticalTaskIds.size).toBeGreaterThan(0);
  });
});
