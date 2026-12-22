import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { UsageBar } from "./usage-bar";

afterEach(cleanup);

describe("UsageBar", () => {
  it("sizes each segment against the max and places the marker", () => {
    const { container } = render(
      <UsageBar
        max={8}
        segments={[
          { key: "a", hours: 2, color: "#111", label: "A" },
          { key: "b", hours: 4, color: "#222", label: "B" },
        ]}
        marker={{ hours: 6, label: "agreed" }}
      />,
    );
    const width = (key: string) =>
      (container.querySelector(`[data-segment="${key}"]`) as HTMLElement).style
        .width;
    expect(width("a")).toBe("25%");
    expect(width("b")).toBe("50%");
    expect(
      (container.querySelector("[data-marker]") as HTMLElement).style.left,
    ).toBe("75%");
  });

  it("clamps overflow and survives a zero max", () => {
    const { container } = render(
      <>
        <UsageBar max={4} segments={[{ key: "a", hours: 9, label: "A" }]} />
        <UsageBar max={0} segments={[{ key: "z", hours: 3, label: "Z" }]} />
      </>,
    );
    expect(
      (container.querySelector('[data-segment="a"]') as HTMLElement).style
        .width,
    ).toBe("100%");
    expect(
      (container.querySelector('[data-segment="z"]') as HTMLElement).style
        .width,
    ).toBe("0%");
  });

  it("describes the bar for screen readers, skipping empty segments", () => {
    const { getByRole } = render(
      <UsageBar
        max={8}
        segments={[
          { key: "a", hours: 2, label: "Support" },
          { key: "b", hours: 0, label: "Empty" },
        ]}
      />,
    );
    expect(getByRole("img")).toHaveAttribute("aria-label", "Support 2");
  });
});
