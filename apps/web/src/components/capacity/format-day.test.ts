import { describe, expect, it } from "vite-plus/test";
import { formatDay } from "./format-day";

describe("formatDay", () => {
  it("shows the placeholder for an unset date", () => {
    expect(formatDay(null, "TBD")).toBe("TBD");
    expect(formatDay("", "TBD")).toBe("TBD");
  });

  it("formats a calendar day without shifting it by timezone", () => {
    expect(formatDay("2026-03-01", "TBD")).toContain("1");
    expect(formatDay("2026-03-01", "TBD")).toContain("2026");
  });
});
