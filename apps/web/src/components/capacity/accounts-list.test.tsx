import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AccountsList } from "./accounts-list";

vi.mock("@/lib/i18n", () => ({ i18n: { resolvedLanguage: "en-US" } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    params,
  }: {
    children?: ReactNode;
    className?: string;
    params: { accountId: string };
  }) => (
    <a href={`/capacity/${params.accountId}`} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/queries/capacity/use-capacity-queries", () => ({
  useCapacityAccounts: () => ({
    isLoading: false,
    data: [
      {
        id: "a1",
        name: "Cuenta A",
        version: 1,
        clientLabel: null,
        cycleStart: null,
        cycleEnd: null,
        visibleToClient: false,
      },
    ],
  }),
}));
vi.mock("@/hooks/mutations/capacity/use-capacity-accounts", () => ({
  useCreateCapacityAccount: () => ({ isPending: false }),
  useArchiveCapacityAccount: () => ({ isPending: false }),
}));

afterEach(cleanup);

describe("AccountsList", () => {
  it("makes the whole card navigable through its title link", () => {
    render(<AccountsList workspaceId="w1" />);
    const link = screen.getByRole("link", { name: "Cuenta A" });
    expect(link).toHaveAttribute("href", "/capacity/a1");
    // The stretched link covers the card; the archive button stays above it.
    expect(link.className).toContain("after:inset-0");
    expect(link.closest("[data-slot=card]")?.className).toContain("relative");
    expect(
      screen.getByRole("button", { name: "capacity:list.archiveNamed" })
        .className,
    ).toContain("z-10");
  });
});
