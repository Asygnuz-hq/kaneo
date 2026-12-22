import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import CommentInput from "./comment-input";

const createComment = vi.fn().mockResolvedValue({});

afterEach(() => {
  cleanup();
  createComment.mockClear();
});

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/hooks/mutations/comment/use-create-comment", () => ({
  default: () => ({ mutateAsync: createComment, isPending: false }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock("@/components/shortcuts/shortcut-keys", () => ({
  ShortcutKeys: () => null,
}));

vi.mock("@/components/activity/comment-editor", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

async function submit(text: string) {
  fireEvent.change(screen.getByLabelText("editor"), {
    target: { value: text },
  });
  fireEvent.click(
    screen.getAllByRole("button").find((b) => !b.hasAttribute("aria-label"))!,
  );
  await waitFor(() => expect(createComment).toHaveBeenCalled());
}

describe("CommentInput visibleToClient", () => {
  it("hides the switch when the task has no client", () => {
    render(<CommentInput taskId="t1" />);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("does not send the flag unless the switch is on", async () => {
    render(<CommentInput taskId="t1" canShareWithClient />);
    expect(screen.getByRole("switch")).not.toBeChecked();
    await submit("internal");
    expect(createComment).toHaveBeenCalledWith({
      taskId: "t1",
      comment: "internal",
    });
  });

  it("sends visibleToClient when the switch is on", async () => {
    render(<CommentInput taskId="t1" canShareWithClient />);
    fireEvent.click(screen.getByRole("switch"));
    await submit("hi client");
    expect(createComment).toHaveBeenCalledWith({
      taskId: "t1",
      comment: "hi client",
      visibleToClient: true,
    });
  });
});
