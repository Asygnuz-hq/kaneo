import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { capacityKeys } from "@/hooks/queries/capacity/use-capacity-queries";
import { HttpError } from "@/lib/http-error";
import { useCapacityEditor } from "./use-capacity-editor";

const api = vi.hoisted(() => ({
  upsertMember: vi.fn(),
  setAllocation: vi.fn(),
  removeAllocation: vi.fn(),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));

vi.mock("@/fetchers/capacity/parts", () => api);
vi.mock("@/fetchers/capacity/accounts", () => ({ updateAccount: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const key = capacityKeys.account("w1", "a1");

function setup(version = 3) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(key, { account: { version } });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useCapacityEditor("w1", "a1"), {
    wrapper,
  });
  return { result, queryClient, invalidate };
}

beforeEach(() => vi.clearAllMocks());

describe("useCapacityEditor", () => {
  it("sends the account version the screen holds", async () => {
    api.upsertMember.mockResolvedValue({ version: 4 });
    const { result } = setup(3);
    await act(() => result.current.saveMember("u1", { noReserve: true }));
    expect(api.upsertMember).toHaveBeenCalledWith(
      { workspaceId: "w1", accountId: "a1" },
      "u1",
      { noReserve: true, version: 3 },
    );
    expect(result.current.conflict).toBe(false);
  });

  it("on 409 warns, reloads the account and keeps the change unapplied", async () => {
    api.upsertMember.mockRejectedValue(new HttpError(409, "stale"));
    const { result, invalidate } = setup();
    let ok = true;
    await act(async () => {
      ok = await result.current.saveMember("u1", { noReserve: true });
    });
    expect(ok).toBe(false);
    await waitFor(() => expect(result.current.conflict).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("capacity:conflict.title");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: key });

    act(() => result.current.dismissConflict());
    expect(result.current.conflict).toBe(false);
  });

  it("a different error shows its message without the conflict notice", async () => {
    api.upsertMember.mockRejectedValue(new HttpError(500, "boom"));
    const { result } = setup();
    await act(() => result.current.saveMember("u1", {}));
    expect(toast.error).toHaveBeenCalledWith("boom");
    expect(result.current.conflict).toBe(false);
  });

  it("a cell at zero removes the allocation, above zero sets it", async () => {
    api.setAllocation.mockResolvedValue({ version: 4 });
    api.removeAllocation.mockResolvedValue({ id: "x" });
    const { result } = setup(7);
    await act(() => result.current.setCell("s1", "u1", 2.5));
    await act(() => result.current.setCell("s1", "u1", 0));
    const scope = { workspaceId: "w1", accountId: "a1" };
    expect(api.setAllocation).toHaveBeenCalledWith(scope, "s1", "u1", 2.5, 7);
    expect(api.removeAllocation).toHaveBeenCalledWith(scope, "s1", "u1", 7);
  });
});
