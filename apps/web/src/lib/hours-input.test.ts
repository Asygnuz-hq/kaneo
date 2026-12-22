import { describe, expect, it } from "vite-plus/test";
import { normalizeHoursText } from "./hours-input";

describe("normalizeHoursText", () => {
  it("turns a lone comma into the locale decimal", () => {
    expect(normalizeHoursText("7,5", "en-US")).toBe("7.5");
    expect(normalizeHoursText("1,", "en-US")).toBe("1.");
    expect(normalizeHoursText("7,5", "es-ES")).toBe("7,5");
  });

  it("leaves everything else alone", () => {
    expect(normalizeHoursText("7.5", "en-US")).toBe("7.5");
    expect(normalizeHoursText("1,200.5", "en-US")).toBe("1,200.5");
    expect(normalizeHoursText("8", "en-US")).toBe("8");
  });
});

describe("formatNumber", () => {
  it("follows the locale decimal", async () => {
    const { formatNumber } = await import("./format");
    expect(formatNumber(0.8, 2, "es-ES")).toBe("0,8");
    expect(formatNumber(0.8, 2, "en-US")).toBe("0.8");
    expect(formatNumber(2.456, 2, "en-US")).toBe("2.46");
  });
});
