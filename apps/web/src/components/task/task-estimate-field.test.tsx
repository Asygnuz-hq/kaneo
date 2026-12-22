import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type Task from "@/types/task";
import { TaskEstimateField } from "./task-estimate-field";

const mutate = vi.hoisted(() => vi.fn());
const perm = vi.hoisted(() => ({ canUpdate: true, lang: "en-US" }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      get resolvedLanguage() {
        return perm.lang;
      },
    },
  }),
}));
vi.mock("@/hooks/mutations/task/use-update-task-estimate", () => ({
  useUpdateTaskEstimate: () => ({ mutate, isPending: false }),
}));
vi.mock("@/hooks/use-workspace-permission", () => ({
  useWorkspacePermission: () => ({ canUpdateTasks: () => perm.canUpdate }),
}));

beforeEach(() => {
  mutate.mockClear();
  perm.canUpdate = true;
  perm.lang = "en-US";
});
afterEach(cleanup);

const task = (estimatedHours: number | null) =>
  ({ id: "t1", projectId: "p1", estimatedHours }) as Task;

const edit = (value: string) => {
  const input = screen.getByRole("textbox", {
    name: "tasks:properties.estimate",
  });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe("TaskEstimateField", () => {
  it("shows the saved estimate", () => {
    render(<TaskEstimateField task={task(6.5)} />);
    expect(
      screen.getByRole("textbox", { name: "tasks:properties.estimate" }),
    ).toHaveValue("6.5");
  });

  it("saves a committed value for this task", () => {
    render(<TaskEstimateField task={task(null)} />);
    edit("4");
    expect(mutate).toHaveBeenCalledWith(
      { taskId: "t1", projectId: "p1", estimatedHours: 4 },
      expect.anything(),
    );
  });

  it("saves with Enter and reads a decimal comma in es-ES", () => {
    perm.lang = "es-ES";
    render(<TaskEstimateField task={task(null)} />);
    const input = screen.getByRole("textbox", {
      name: "tasks:properties.estimate",
    });
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "7,5" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ estimatedHours: 7.5 }),
      expect.anything(),
    );
  });

  it("reads a lone comma as a decimal in en-US too", () => {
    render(<TaskEstimateField task={task(null)} />);
    edit("7,5");
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ estimatedHours: 7.5 }),
      expect.anything(),
    );
  });

  it("shows the hours unit", () => {
    render(<TaskEstimateField task={task(null)} />);
    expect(screen.getByText("tasks:properties.estimateUnit")).toBeTruthy();
  });

  it("clears the estimate with an empty field", () => {
    render(<TaskEstimateField task={task(3)} />);
    edit("");
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ estimatedHours: null }),
      expect.anything(),
    );
  });

  it("does not save when nothing changed", () => {
    render(<TaskEstimateField task={task(3)} />);
    edit("3");
    expect(mutate).not.toHaveBeenCalled();
  });

  it("is read-only without task:update", () => {
    perm.canUpdate = false;
    render(<TaskEstimateField task={task(3)} />);
    expect(
      screen.getByRole("textbox", { name: "tasks:properties.estimate" }),
    ).toBeDisabled();
  });
});
