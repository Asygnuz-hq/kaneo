import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

const api = client.capacity.workspace[":workspaceId"].absences;

export type CreateAbsenceBody = InferRequestType<typeof api.$post>["json"];

export async function listAbsences(
  workspaceId: string,
  range: { from: string; to: string },
) {
  const response = await api.$get({ param: { workspaceId }, query: range });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function createAbsence(
  workspaceId: string,
  json: CreateAbsenceBody,
) {
  const response = await api.$post({ param: { workspaceId }, json });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function deleteAbsence(workspaceId: string, absenceId: string) {
  const response = await api[":absenceId"].$delete({
    param: { workspaceId, absenceId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
