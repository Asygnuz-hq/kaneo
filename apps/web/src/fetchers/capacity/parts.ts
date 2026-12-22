import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import { HttpError } from "@/lib/http-error";

const account =
  client.capacity.workspace[":workspaceId"].accounts[":accountId"];

export type Scope = { workspaceId: string; accountId: string };
export type MemberBody = InferRequestType<
  (typeof account.members)[":userId"]["$put"]
>["json"];
export type CreateStreamBody = InferRequestType<
  typeof account.streams.$post
>["json"];
export type UpdateStreamBody = InferRequestType<
  (typeof account.streams)[":streamId"]["$put"]
>["json"];

export async function upsertMember(
  scope: Scope,
  userId: string,
  json: MemberBody,
) {
  const response = await account.members[":userId"].$put({
    param: { ...scope, userId },
    json,
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function removeMember(
  scope: Scope,
  userId: string,
  version: number,
) {
  const response = await account.members[":userId"].$delete({
    param: { ...scope, userId },
    json: { version },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function createStream(scope: Scope, json: CreateStreamBody) {
  const response = await account.streams.$post({ param: scope, json });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function updateStream(
  scope: Scope,
  streamId: string,
  json: UpdateStreamBody,
) {
  const response = await account.streams[":streamId"].$put({
    param: { ...scope, streamId },
    json,
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function deleteStream(
  scope: Scope,
  streamId: string,
  version: number,
) {
  const response = await account.streams[":streamId"].$delete({
    param: { ...scope, streamId },
    json: { version },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function setAllocation(
  scope: Scope,
  streamId: string,
  userId: string,
  hoursPerDay: number,
  version: number,
) {
  const response = await account.streams[":streamId"].allocations[
    ":userId"
  ].$put({
    param: { ...scope, streamId, userId },
    json: { hoursPerDay, version },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}

export async function removeAllocation(
  scope: Scope,
  streamId: string,
  userId: string,
  version: number,
) {
  const response = await account.streams[":streamId"].allocations[
    ":userId"
  ].$delete({
    param: { ...scope, streamId, userId },
    json: { version },
  });
  if (!response.ok) throw await HttpError.fromResponse(response);
  return response.json();
}
