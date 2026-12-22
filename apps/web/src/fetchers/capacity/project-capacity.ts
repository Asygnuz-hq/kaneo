import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";

export async function getProjectCapacity(projectId: string, weeks: number) {
  const response = await client.capacity.project[":projectId"].$get({
    param: { projectId },
    query: { weeks: String(weeks) },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
