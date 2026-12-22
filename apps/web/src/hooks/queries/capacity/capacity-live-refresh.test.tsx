import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useCapacityClientView, useLiveAccount } from "./use-capacity-queries";
import { useProjectCapacity } from "./use-project-capacity";

vi.mock("@/fetchers/capacity/accounts", () => ({
  getClientView: vi.fn(() => new Promise(() => {})),
  getLiveAccount: vi.fn(() => new Promise(() => {})),
  listAccounts: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/fetchers/capacity/project-capacity", () => ({
  getProjectCapacity: vi.fn(() => new Promise(() => {})),
}));

afterEach(cleanup);

describe("capacity live refresh", () => {
  it("polls while visible and refetches on focus", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { refetchOnWindowFocus: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    renderHook(
      () => {
        useLiveAccount("w", "a");
        useCapacityClientView("w", "a", true);
        useProjectCapacity("p");
      },
      { wrapper },
    );
    const queries = client.getQueryCache().getAll();
    expect(queries).toHaveLength(3);
    for (const q of queries) {
      expect(q.options.refetchInterval).toBe(20_000);
      expect(q.options.refetchIntervalInBackground).toBe(false);
      expect(q.options.refetchOnWindowFocus).toBe(true);
    }
  });
});
