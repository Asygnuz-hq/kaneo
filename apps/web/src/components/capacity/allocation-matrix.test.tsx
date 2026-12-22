import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AllocationMatrix } from "./allocation-matrix";
import type {
  AccountMember,
  AccountStream,
  Allocation,
  PersonResult,
} from "./types";

vi.mock("@/lib/i18n", () => ({ i18n: { resolvedLanguage: "en-US" } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { resolvedLanguage: "en-US" },
    t: (key: string, opts?: { hours?: string }) =>
      opts?.hours ? `${key}:${opts.hours}` : key,
  }),
}));

afterEach(cleanup);

const members = [
  { userId: "u1", name: "Ana" },
  { userId: "u2", name: "Beto" },
] as AccountMember[];
const streams = [
  { id: "s1", name: "Support", color: null },
  { id: "s2", name: "Portal", color: "#059669" },
] as AccountStream[];
const allocations: Allocation[] = [
  { streamId: "s1", userId: "u1", hoursPerDay: 2 },
  { streamId: "s2", userId: "u1", hoursPerDay: 3 },
  { streamId: "s1", userId: "u2", hoursPerDay: 7 },
];
const person = (userId: string, jornada: number, overloadH: number) =>
  ({
    userId,
    jornada,
    reserveH: 1,
    overloadH,
    light: overloadH > 0 ? "red" : "green",
  }) as PersonResult;
const people = [person("u1", 8, 0), person("u2", 8, 0.5)];

function setup(onChange = vi.fn()) {
  render(
    <AllocationMatrix
      members={members}
      streams={streams}
      allocations={allocations}
      people={people}
      onChange={onChange}
    />,
  );
  return onChange;
}

describe("AllocationMatrix", () => {
  it("shows row totals, free hours and column totals", () => {
    setup();
    const ana = within(screen.getByText("Ana").closest("tr") as HTMLElement);
    // assigned 5, reserve 1, free 8 - 1 - 5 = 2
    expect(ana.getByText("5")).toBeInTheDocument();
    expect(ana.getByText("2", { selector: "td" })).toBeInTheDocument();
    const columns = [...document.querySelectorAll('[data-total="column"]')];
    expect(columns.map((c) => c.textContent)).toEqual(["9", "3"]);
    expect(document.querySelector('[data-total="grand"]')?.textContent).toBe(
      "12",
    );
  });

  it("flags only the person who is over their day", () => {
    setup();
    const alerts = document.querySelectorAll('[data-alert="overload"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].closest("tr")).toHaveTextContent("Beto");
    expect(alerts[0]).toHaveTextContent("capacity:matrix.overload:0.5");
  });

  it("never shows the live-load light: a day within the jornada is not over", () => {
    render(
      <AllocationMatrix
        members={members}
        streams={streams}
        allocations={allocations}
        people={[{ ...person("u1", 8, 0), light: "red" }, person("u2", 8, 0)]}
        onChange={vi.fn()}
      />,
    );
    expect(screen.queryByText("capacity:light.red")).toBeNull();
    expect(screen.getAllByText("capacity:matrix.withinDay")).toHaveLength(2);
  });

  const edit = (cell: HTMLElement, value: string) => {
    fireEvent.focus(cell);
    fireEvent.change(cell, { target: { value } });
    fireEvent.blur(cell);
  };

  it("reports a committed edit and ignores an unchanged one", () => {
    const onChange = setup();
    const cell = screen.getByRole("textbox", { name: "Ana · Support" });
    edit(cell, "2");
    expect(onChange).not.toHaveBeenCalled();
    edit(cell, "4");
    expect(onChange).toHaveBeenCalledWith("s1", "u1", 4);
  });

  it("clearing a cell reports zero so the allocation is removed", () => {
    const onChange = setup();
    edit(screen.getByRole("textbox", { name: "Ana · Support" }), "");
    expect(onChange).toHaveBeenCalledWith("s1", "u1", 0);
  });

  it("reads a lone comma as a decimal", () => {
    const onChange = setup();
    edit(screen.getByRole("textbox", { name: "Ana · Support" }), "1,5");
    expect(onChange).toHaveBeenCalledWith("s1", "u1", 1.5);
  });

  it("pins the person and the totals/status columns while scrolling", () => {
    setup();
    const pinned = (el: Element | null) =>
      expect(el?.className).toContain("sticky");
    pinned(screen.getByText("capacity:matrix.person"));
    pinned(screen.getByText("Ana"));
    pinned(screen.getByText("capacity:matrix.status"));
    pinned(document.querySelector('[data-total="row"]'));
  });
});
