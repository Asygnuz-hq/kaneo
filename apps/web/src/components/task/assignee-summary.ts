import type Task from "@/types/task";

type Person = {
  name: string | null | undefined;
  image: string | null | undefined;
};

// ASYGNUZ: a task can have several assignees (task.assignees) plus external
// contacts without an account (task.externalAssignees); the legacy single
// assignee (task.userId) is the fallback while both lists are empty.
export function summarizeAssignees(task: Task, legacy: Person) {
  const people: Person[] = [
    ...(task.assignees ?? []),
    ...(task.externalAssignees ?? []).map(({ name }) => ({
      name,
      image: null,
    })),
  ];
  if (people.length === 0) {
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
    name: people[0].name,
    image: people[0].image,
    extra: people.length - 1,
    names: people.flatMap(({ name }) => (name ? [name] : [])),
  };
}
