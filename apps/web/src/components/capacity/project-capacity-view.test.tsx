import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import ProjectCapacityView from "./project-capacity-view";

const state = vi.hoisted(() => ({
  data: undefined as unknown,
  canManage: true,
}));

vi.mock("@/lib/i18n", () => ({ i18n: { resolvedLanguage: "en-US" } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts?.count !== undefined ? `${key}:${opts.count}` : key,
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children?: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@/hooks/queries/capacity/use-project-capacity", () => ({
  useProjectCapacity: () => ({ data: state.data, isLoading: false }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canManageSettings: () => state.canManage }),
}));

afterEach(cleanup);

const horizon = {
  start: "2026-01-05",
  end: "2026-02-15",
  weeks: 6,
  workingDays: 30,
};

describe("ProjectCapacityView", () => {
  it("shows load, agreed and other hours per person with the right status", () => {
    state.data = {
      linked: true,
      horizon,
      people: [
        { userId: "a", name: "Ana", pendingH: 12, assignedH: 10, otherH: 40 },
        { userId: "b", name: "Beto", pendingH: 2, assignedH: 10, otherH: 0 },
      ],
      unassignedPendingH: 3,
      tasksWithoutEstimate: 2,
    };
    render(<ProjectCapacityView projectId="p" workspaceId="w" />);
    const ana = screen.getByText("Ana").closest("tr") as HTMLElement;
    expect(ana).toHaveTextContent("12");
    expect(ana).toHaveTextContent("40");
    expect(ana).toHaveTextContent("capacity:light.red");
    expect(screen.getByText("Beto").closest("tr")).toHaveTextContent(
      "capacity:light.green",
    );
    expect(screen.getByText("capacity:board.unassigned")).toBeInTheDocument();
    expect(
      screen.getByText("capacity:board.withoutEstimate:2"),
    ).toBeInTheDocument();
  });

  it("invites managers to link an unlinked project", () => {
    state.data = { linked: false, horizon, people: [] };
    state.canManage = true;
    render(<ProjectCapacityView projectId="p" workspaceId="w" />);
    expect(screen.getByText("capacity:board.emptyTitle")).toBeInTheDocument();
    expect(screen.getByText("capacity:board.link")).toBeInTheDocument();
  });

  it("only explains it to people who cannot link", () => {
    state.data = { linked: false, horizon, people: [] };
    state.canManage = false;
    render(<ProjectCapacityView projectId="p" workspaceId="w" />);
    expect(
      screen.getByText("capacity:board.emptyDescriptionNoAccess"),
    ).toBeInTheDocument();
    expect(screen.queryByText("capacity:board.link")).toBeNull();
  });
});
