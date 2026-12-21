import type Task from "@/types/task";

type Person = {
  name: string | null | undefined;
  image: string | null | undefined;
};

// ASYGNUZ: a task can have several assignees (task.assignees); the legacy
// single assignee (task.userId) is the fallback while the list is empty.
export function summarizeAssignees(task: Task, legacy: Person) {
  const list = task.assignees ?? [];
  if (list.length === 0) {
    return {
      assigned: Boolean(task.userId),
      name: legacy.name,
      image: legacy.image,
      extra: 0,
      names: legacy.name ? [legacy.name] : [],
    };
  }
  return {
    assigned: true,
    name: list[0].name,
    image: list[0].image,
    extra: list.length - 1,
    names: list.flatMap((assignee) => (assignee.name ? [assignee.name] : [])),
  };
}
