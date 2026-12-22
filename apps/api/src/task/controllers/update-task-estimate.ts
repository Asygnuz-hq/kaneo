import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import { taskTable } from "../../database/schema";
import { publishEvent } from "../../events";

// ASYGNUZ: estimated effort in hours (null clears it). Capacity reads it live.
async function updateTaskEstimate({
  id,
  estimatedHours,
  currentUserId,
}: {
  id: string;
  estimatedHours: number | null;
  currentUserId: string;
}) {
  const [updated] = await db
    .update(taskTable)
    .set({ estimatedHours })
    .where(eq(taskTable.id, id))
    .returning({
      id: taskTable.id,
      projectId: taskTable.projectId,
      title: taskTable.title,
      status: taskTable.status,
      estimatedHours: taskTable.estimatedHours,
    });

  if (!updated) throw new HTTPException(404, { message: "Task not found" });

  await publishEvent("task.updated", {
    taskId: updated.id,
    projectId: updated.projectId,
    title: updated.title,
    status: updated.status,
    userId: currentUserId,
  });

  return { id: updated.id, estimatedHours: updated.estimatedHours };
}

export default updateTaskEstimate;
