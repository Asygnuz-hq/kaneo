import { isNotNull, sql } from "drizzle-orm";
import db from "../database";
import { taskAssigneeTable, taskTable } from "../database/schema";

// Every (task, person) pair: the primary task.user_id plus all task_assignee
// rows. A UNION (not UNION ALL) keeps a person who is both from counting twice
// on the same task. Left-join it on task id; a task with no pair is unassigned.
// A function, not a constant: building it touches the lazy database pool.
export const taskAssignment = () =>
  db
    .select({
      taskId: taskAssigneeTable.taskId,
      userId: taskAssigneeTable.userId,
    })
    .from(taskAssigneeTable)
    .union(
      db
        .select({
          taskId: taskTable.id,
          userId: sql<string>`${taskTable.userId}`.as("user_id"),
        })
        .from(taskTable)
        .where(isNotNull(taskTable.userId)),
    )
    .as("task_assignment");
