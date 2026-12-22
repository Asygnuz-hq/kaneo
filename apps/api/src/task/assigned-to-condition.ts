import { and, eq, exists, sql } from "drizzle-orm";
import db from "../database";
import { taskAssigneeTable, taskTable } from "../database/schema";

// A task belongs to someone through the legacy task.user_id (primary assignee)
// or through any task_assignee row (extra assignees added from the panel).
export function assignedToCondition(userId: string) {
  return sql`(${eq(taskTable.userId, userId)} or ${exists(
    db
      .select({ one: taskAssigneeTable.taskId })
      .from(taskAssigneeTable)
      .where(
        and(
          eq(taskAssigneeTable.taskId, taskTable.id),
          eq(taskAssigneeTable.userId, userId),
        ),
      ),
  )})`;
}
