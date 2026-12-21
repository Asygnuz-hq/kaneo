import { desc, eq } from "drizzle-orm";
import db from "../../database";
import { activityTable } from "../../database/schema";
import { externalActivityName } from "../external-actor";
import { redactInaccessibleMoves } from "../redact-inaccessible-moves";
import getReactionsByActivityIds from "./get-reactions-by-activity-ids";

async function getActivitiesFromTaskId(
  taskId: string,
  viewerId: string,
  limit?: number,
) {
  const activities = await db.query.activityTable.findMany({
    where: eq(activityTable.taskId, taskId),
    orderBy: [desc(activityTable.createdAt), desc(activityTable.id)],
    limit,
  });

  activities.forEach((x) => {
    x.externalUserName = externalActivityName(x);
    if (x.content && x.type !== "comment") {
      x.content = x.content.replace(/\n+/g, "\n");
    }
  });

  const reactionsByActivityId = await getReactionsByActivityIds(
    activities.filter((a) => a.type === "comment").map((a) => a.id),
    viewerId,
  );
  const redacted = await redactInaccessibleMoves(viewerId, activities);

  return redacted.map((activity) => ({
    ...activity,
    reactions: reactionsByActivityId.get(activity.id) ?? [],
  }));
}

export default getActivitiesFromTaskId;
