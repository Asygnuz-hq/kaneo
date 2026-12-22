import { expect, it } from "vite-plus/test";
import { KIND_COLOR, streamColor } from "./light";

it("colors a stream by its kind only", () => {
  expect(streamColor("service")).toBe(KIND_COLOR.service);
  expect(streamColor("project")).toBe(KIND_COLOR.project);
});
