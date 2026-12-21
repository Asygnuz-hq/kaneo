import { describe, expect, it } from "vite-plus/test";
import type Task from "@/types/task";
import { summarizeAssignees } from "./assignee-summary";

const legacy = { name: "Legacy", image: null };
const task = (changes: Partial<Task>) => changes as Task;

describe("summarizeAssignees", () => {
  it("falls back to the single legacy assignee", () => {
    expect(summarizeAssignees(task({ userId: "u1" }), legacy)).toMatchObject({
      assigned: true,
      name: "Legacy",
      extra: 0,
    });
    expect(summarizeAssignees(task({ userId: null }), legacy).assigned).toBe(
      false,
    );
  });

  it("uses the first assignee and counts the rest", () => {
    const summary = summarizeAssignees(
      task({
        userId: null,
        assignees: [
          { id: "a", name: "Ana", image: null },
          { id: "b", name: "Beto", image: null },
          { id: "c", name: "Cris", image: null },
        ],
      }),
      legacy,
    );
    expect(summary).toMatchObject({ assigned: true, name: "Ana", extra: 2 });
    expect(summary.names).toEqual(["Ana", "Beto", "Cris"]);
  });

  it("counts external contacts as assignees", () => {
    const summary = summarizeAssignees(
      task({
        userId: null,
        assignees: [{ id: "a", name: "Ana", image: null }],
        externalAssignees: [{ id: "x", name: "Proveedor" }],
      }),
      legacy,
    );
    expect(summary).toMatchObject({ name: "Ana", extra: 1 });
    expect(summary.names).toEqual(["Ana", "Proveedor"]);
    expect(
      summarizeAssignees(
        task({ externalAssignees: [{ id: "x", name: "Proveedor" }] }),
        legacy,
      ),
    ).toMatchObject({ assigned: true, name: "Proveedor", extra: 0 });
  });
});
