import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

const api = client.capacity.workspace[":workspaceId"];

export type CreateAccountBody = InferRequestType<
  typeof api.accounts.$post
>["json"];
export type UpdateAccountBody = InferRequestType<
  (typeof api.accounts)[":accountId"]["$put"]
>["json"];

export async function listAccounts(workspaceId: string) {
  const response = await api.accounts.$get({ param: { workspaceId } });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function createAccount(
  workspaceId: string,
  json: CreateAccountBody,
) {
  const response = await api.accounts.$post({ param: { workspaceId }, json });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function getLiveAccount(workspaceId: string, accountId: string) {
  const response = await api.accounts[":accountId"].$get({
    param: { workspaceId, accountId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function updateAccount(
  workspaceId: string,
  accountId: string,
  json: UpdateAccountBody,
) {
  const response = await api.accounts[":accountId"].$put({
    param: { workspaceId, accountId },
    json,
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function deleteAccount(workspaceId: string, accountId: string) {
  const response = await api.accounts[":accountId"].$delete({
    param: { workspaceId, accountId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function getClientView(workspaceId: string, accountId: string) {
  const response = await api.accounts[":accountId"]["client-view"].$get({
    param: { workspaceId, accountId },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
