import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { usePortalLocale } from "./use-portal-locale";

const i18n = vi.hoisted(() => ({
  resolvedLanguage: "en-US",
  changeLanguage: vi.fn(async () => {}),
}));
vi.mock("@/lib/i18n", () => ({
  i18n,
  preloadNamespaces: vi.fn(async () => {}),
}));

afterEach(() => {
  cleanup();
  i18n.changeLanguage.mockClear();
});

describe("usePortalLocale", () => {
  it("pins es-ES, then restores the previous language", async () => {
    document.documentElement.lang = "en-US";
    const { result, unmount } = renderHook(() => usePortalLocale());
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
    expect(i18n.changeLanguage).toHaveBeenCalledWith("es-ES");
    expect(document.documentElement.lang).toBe("es-ES");
    unmount();
    expect(document.documentElement.lang).toBe("en-US");
    expect(i18n.changeLanguage).toHaveBeenLastCalledWith("en-US");
  });
});
