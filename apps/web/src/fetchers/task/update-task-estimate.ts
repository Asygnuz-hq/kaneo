import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

async function updateTaskEstimate(
  taskId: string,
  estimatedHours: number | null,
) {
  const response = await client.task["estimated-hours"][":id"].$put({
    param: { id: taskId },
    json: { estimatedHours },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export default updateTaskEstimate;
