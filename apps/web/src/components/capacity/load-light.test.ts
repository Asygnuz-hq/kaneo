import { describe, expect, it } from "vite-plus/test";
import { loadLight } from "./load-light";

describe("loadLight", () => {
  it.each([
    [0, 0, "green"],
    [4, 10, "green"],
    [8.5, 10, "amber"],
    [10, 10, "amber"],
    [10.1, 10, "red"],
    [3, 0, "red"],
  ] as const)("%s open vs %s agreed is %s", (pending, assigned, light) => {
    expect(loadLight(pending, assigned)).toBe(light);
  });
});
