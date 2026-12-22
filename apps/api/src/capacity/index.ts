import { HTTPException } from "hono/http-exception";
import {
  apiRouter,
  createRoute,
  errorResponse,
  jsonResponse,
} from "../openapi";
import {
  hasWorkspacePermission,
  requireWorkspacePermission,
} from "../utils/require-workspace-permission";
import { workspaceAccess } from "../utils/workspace-access-middleware";
import {
  createAbsence,
  deleteAbsence,
  findAbsence,
  listAbsences,
} from "./controllers/absences";
import { removeAllocation, setAllocation } from "./controllers/allocations";
import {
  createAccount,
  deleteAccount,
  listAccounts,
  updateAccount,
} from "./controllers/accounts";
import { getClientView, getLiveAccount } from "./controllers/get-account";
import { getProjectCapacity } from "./controllers/project-capacity";
import { removeMember, upsertMember } from "./controllers/members";
import {
  createStream,
  deleteStream,
  updateStream,
} from "./controllers/streams";
import {
  absenceListSchema,
  absenceSchema,
  accountListSchema,
  accountSchema,
  allocationResultSchema,
  clientViewSchema,
  liveAccountSchema,
  memberResultSchema,
  projectCapacitySchema,
  removedSchema,
  streamResultSchema,
} from "./response";
import {
  absenceParam,
  absencesQuery,
  accountParam,
  allocationBody,
  allocationParam,
  createAbsenceBody,
  createAccountBody,
  createStreamBody,
  memberBody,
  memberParam,
  projectCapacityParam,
  projectCapacityQuery,
  streamParam,
  updateAccountBody,
  updateStreamBody,
  versionBody,
  workspaceParam,
} from "./schema";

// Capacity configuration is as sensitive as rates and budgets (it names every
// project of a client), so reading and editing share one permission.
const settingsAccess = [
  workspaceAccess.fromParam("workspaceId"),
  requireWorkspacePermission({ workspace: ["manage_settings"] }),
] as const;

const settingsErrors = {
  403: errorResponse(
    "No workspace access, or missing workspace:manage_settings permission",
  ),
  404: errorResponse("Unknown workspace or capacity account"),
};
const conflict = errorResponse(
  "The account changed since the supplied version; reload and retry",
);

const json = <T extends import("zod").ZodType>(schema: T) => ({
  required: true,
  content: { "application/json": { schema } },
});

const listAccountsRoute = createRoute({
  method: "get",
  operationId: "listCapacityAccounts",
  path: "/workspace/{workspaceId}/accounts",
  tags: ["Capacity"],
  summary: "List capacity accounts",
  middleware: [...settingsAccess] as const,
  request: { params: workspaceParam },
  responses: {
    200: jsonResponse("The workspace's capacity accounts", accountListSchema),
    ...settingsErrors,
  },
});

const createAccountRoute = createRoute({
  method: "post",
  operationId: "createCapacityAccount",
  path: "/workspace/{workspaceId}/accounts",
  tags: ["Capacity"],
  summary: "Create a capacity account",
  middleware: [...settingsAccess] as const,
  request: { params: workspaceParam, body: json(createAccountBody) },
  responses: {
    201: jsonResponse("The new account", accountSchema),
    ...settingsErrors,
  },
});

const getAccountRoute = createRoute({
  method: "get",
  operationId: "getCapacityAccount",
  path: "/workspace/{workspaceId}/accounts/{accountId}",
  tags: ["Capacity"],
  summary: "Get a capacity account with live calculations",
  description:
    "The account's configuration combined with live data from the linked projects: open tasks, assignees, estimated hours, column progress, blocking relations and logged time. Projects the caller cannot access contribute nothing.",
  middleware: [...settingsAccess] as const,
  request: { params: accountParam },
  responses: {
    200: jsonResponse("The account and its calculation", liveAccountSchema),
    ...settingsErrors,
  },
});

const updateAccountRoute = createRoute({
  method: "put",
  operationId: "updateCapacityAccount",
  path: "/workspace/{workspaceId}/accounts/{accountId}",
  tags: ["Capacity"],
  summary: "Update a capacity account",
  middleware: [...settingsAccess] as const,
  request: { params: accountParam, body: json(updateAccountBody) },
  responses: {
    200: jsonResponse("The updated account", accountSchema),
    400: errorResponse("Invalid cycle dates"),
    409: conflict,
    ...settingsErrors,
  },
});

const deleteAccountRoute = createRoute({
  method: "delete",
  operationId: "deleteCapacityAccount",
  path: "/workspace/{workspaceId}/accounts/{accountId}",
  tags: ["Capacity"],
  summary: "Delete a capacity account",
  middleware: [...settingsAccess] as const,
  request: { params: accountParam },
  responses: {
    200: jsonResponse("The deleted account id", removedSchema),
    ...settingsErrors,
  },
});

const clientViewRoute = createRoute({
  method: "get",
  operationId: "getCapacityClientView",
  path: "/workspace/{workspaceId}/accounts/{accountId}/client-view",
  tags: ["Capacity"],
  summary: "Preview what the client sees",
  description:
    "The live account through the client allowlist: no rates, notes, real hours, emails or user ids.",
  middleware: [...settingsAccess] as const,
  request: { params: accountParam },
  responses: {
    200: jsonResponse("The client view", clientViewSchema),
    ...settingsErrors,
  },
});

const upsertMemberRoute = createRoute({
  method: "put",
  operationId: "upsertCapacityAccountMember",
  path: "/workspace/{workspaceId}/accounts/{accountId}/members/{userId}",
  tags: ["Capacity"],
  summary: "Add or update a person in the account",
  middleware: [...settingsAccess] as const,
  request: { params: memberParam, body: json(memberBody) },
  responses: {
    200: jsonResponse("The member", memberResultSchema),
    400: errorResponse("The user is not a member of the workspace"),
    409: conflict,
    ...settingsErrors,
  },
});

const removeMemberRoute = createRoute({
  method: "delete",
  operationId: "removeCapacityAccountMember",
  path: "/workspace/{workspaceId}/accounts/{accountId}/members/{userId}",
  tags: ["Capacity"],
  summary: "Remove a person from the account and their allocations",
  middleware: [...settingsAccess] as const,
  request: {
    params: memberParam,
    body: { content: json(versionBody).content },
  },
  responses: {
    200: jsonResponse("The removed user id", removedSchema),
    409: conflict,
    ...settingsErrors,
  },
});

const createStreamRoute = createRoute({
  method: "post",
  operationId: "createCapacityStream",
  path: "/workspace/{workspaceId}/accounts/{accountId}/streams",
  tags: ["Capacity"],
  summary: "Create a stream (a project or a service)",
  middleware: [...settingsAccess] as const,
  request: { params: accountParam, body: json(createStreamBody) },
  responses: {
    201: jsonResponse("The stream", streamResultSchema),
    400: errorResponse("The project is not in this workspace"),
    409: conflict,
    ...settingsErrors,
  },
});

const updateStreamRoute = createRoute({
  method: "put",
  operationId: "updateCapacityStream",
  path: "/workspace/{workspaceId}/accounts/{accountId}/streams/{streamId}",
  tags: ["Capacity"],
  summary: "Update a stream",
  middleware: [...settingsAccess] as const,
  request: { params: streamParam, body: json(updateStreamBody) },
  responses: {
    200: jsonResponse("The stream", streamResultSchema),
    400: errorResponse("The project is not in this workspace"),
    409: conflict,
    ...settingsErrors,
  },
});

const deleteStreamRoute = createRoute({
  method: "delete",
  operationId: "deleteCapacityStream",
  path: "/workspace/{workspaceId}/accounts/{accountId}/streams/{streamId}",
  tags: ["Capacity"],
  summary: "Delete a stream and its allocations",
  middleware: [...settingsAccess] as const,
  request: {
    params: streamParam,
    body: { content: json(versionBody).content },
  },
  responses: {
    200: jsonResponse("The deleted stream id", removedSchema),
    409: conflict,
    ...settingsErrors,
  },
});

const setAllocationRoute = createRoute({
  method: "put",
  operationId: "setCapacityAllocation",
  path: "/workspace/{workspaceId}/accounts/{accountId}/streams/{streamId}/allocations/{userId}",
  tags: ["Capacity"],
  summary: "Set a person's hours per day on a stream",
  middleware: [...settingsAccess] as const,
  request: { params: allocationParam, body: json(allocationBody) },
  responses: {
    200: jsonResponse("The allocation", allocationResultSchema),
    400: errorResponse("The person is not in the account"),
    409: conflict,
    ...settingsErrors,
  },
});

const removeAllocationRoute = createRoute({
  method: "delete",
  operationId: "removeCapacityAllocation",
  path: "/workspace/{workspaceId}/accounts/{accountId}/streams/{streamId}/allocations/{userId}",
  tags: ["Capacity"],
  summary: "Remove a person's allocation on a stream",
  middleware: [...settingsAccess] as const,
  request: {
    params: allocationParam,
    body: { content: json(versionBody).content },
  },
  responses: {
    200: jsonResponse("The removed allocation", removedSchema),
    409: conflict,
    ...settingsErrors,
  },
});

const listAbsencesRoute = createRoute({
  method: "get",
  operationId: "listWorkspaceAbsences",
  path: "/workspace/{workspaceId}/absences",
  tags: ["Capacity"],
  summary: "List absences, holidays and eves",
  middleware: [workspaceAccess.fromParam("workspaceId")] as const,
  request: { params: workspaceParam, query: absencesQuery },
  responses: {
    200: jsonResponse("Entries overlapping the range", absenceListSchema),
    403: errorResponse("No access to the workspace"),
    404: errorResponse("Unknown workspace"),
  },
});

const createAbsenceRoute = createRoute({
  method: "post",
  operationId: "createWorkspaceAbsence",
  path: "/workspace/{workspaceId}/absences",
  tags: ["Capacity"],
  summary: "Register an absence, holiday or eve",
  description:
    "Anyone can register their own absence. Absences of other people, and team-wide days, need task:assign.",
  middleware: [workspaceAccess.fromParam("workspaceId")] as const,
  request: { params: workspaceParam, body: json(createAbsenceBody) },
  responses: {
    201: jsonResponse("The entry", absenceSchema),
    400: errorResponse("Invalid dates, or the user is not a member"),
    403: errorResponse("Missing task:assign to register for others"),
    404: errorResponse("Unknown workspace"),
  },
});

const deleteAbsenceRoute = createRoute({
  method: "delete",
  operationId: "deleteWorkspaceAbsence",
  path: "/workspace/{workspaceId}/absences/{absenceId}",
  tags: ["Capacity"],
  summary: "Delete an absence, holiday or eve",
  middleware: [workspaceAccess.fromParam("workspaceId")] as const,
  request: { params: absenceParam },
  responses: {
    200: jsonResponse("The deleted entry id", removedSchema),
    403: errorResponse("Missing task:assign to delete others' entries"),
    404: errorResponse("Unknown workspace or entry"),
  },
});

const projectCapacityRoute = createRoute({
  method: "get",
  operationId: "getProjectCapacity",
  path: "/project/{projectId}",
  tags: ["Capacity"],
  summary: "Capacity of a board",
  description:
    "Estimated load against agreed hours per person for the project's linked stream over the next weeks. Only this project is itemised; hours given to other streams come back aggregated. No rates or account names. Requires access to the project.",
  middleware: [workspaceAccess.fromProject("projectId")] as const,
  request: { params: projectCapacityParam, query: projectCapacityQuery },
  responses: {
    200: jsonResponse("The board's capacity", projectCapacitySchema),
    400: errorResponse("Unknown project"),
    403: errorResponse("No access to the project"),
  },
});

const capacity = apiRouter()
  .openapi(projectCapacityRoute, async (c) => {
    const { projectId } = c.req.valid("param");
    const { weeks } = c.req.valid("query");
    return c.json(
      await getProjectCapacity(
        c.get("workspaceId"),
        projectId,
        c.get("userId"),
        weeks,
      ),
      200,
    );
  })
  .openapi(listAccountsRoute, async (c) =>
    c.json(await listAccounts(c.req.valid("param").workspaceId), 200),
  )
  .openapi(createAccountRoute, async (c) =>
    c.json(
      await createAccount(
        c.req.valid("param").workspaceId,
        c.req.valid("json"),
      ),
      201,
    ),
  )
  .openapi(getAccountRoute, async (c) => {
    const { workspaceId, accountId } = c.req.valid("param");
    return c.json(
      await getLiveAccount(workspaceId, accountId, c.get("userId")),
      200,
    );
  })
  .openapi(updateAccountRoute, async (c) => {
    const { workspaceId, accountId } = c.req.valid("param");
    return c.json(
      await updateAccount(workspaceId, accountId, c.req.valid("json")),
      200,
    );
  })
  .openapi(deleteAccountRoute, async (c) => {
    const { workspaceId, accountId } = c.req.valid("param");
    return c.json(await deleteAccount(workspaceId, accountId), 200);
  })
  .openapi(clientViewRoute, async (c) => {
    const { workspaceId, accountId } = c.req.valid("param");
    return c.json(
      await getClientView(workspaceId, accountId, c.get("userId")),
      200,
    );
  })
  .openapi(upsertMemberRoute, async (c) => {
    const { workspaceId, accountId, userId } = c.req.valid("param");
    return c.json(
      await upsertMember(workspaceId, accountId, userId, c.req.valid("json")),
      200,
    );
  })
  .openapi(removeMemberRoute, async (c) => {
    const { workspaceId, accountId, userId } = c.req.valid("param");
    const body = c.req.valid("json");
    return c.json(
      await removeMember(workspaceId, accountId, userId, body?.version),
      200,
    );
  })
  .openapi(createStreamRoute, async (c) => {
    const { workspaceId, accountId } = c.req.valid("param");
    return c.json(
      await createStream(workspaceId, accountId, c.req.valid("json")),
      201,
    );
  })
  .openapi(updateStreamRoute, async (c) => {
    const { workspaceId, accountId, streamId } = c.req.valid("param");
    return c.json(
      await updateStream(workspaceId, accountId, streamId, c.req.valid("json")),
      200,
    );
  })
  .openapi(deleteStreamRoute, async (c) => {
    const { workspaceId, accountId, streamId } = c.req.valid("param");
    const body = c.req.valid("json");
    return c.json(
      await deleteStream(workspaceId, accountId, streamId, body?.version),
      200,
    );
  })
  .openapi(setAllocationRoute, async (c) => {
    const { workspaceId, accountId, streamId, userId } = c.req.valid("param");
    const { hoursPerDay, version } = c.req.valid("json");
    return c.json(
      await setAllocation(
        workspaceId,
        accountId,
        streamId,
        userId,
        hoursPerDay,
        version,
      ),
      200,
    );
  })
  .openapi(removeAllocationRoute, async (c) => {
    const { workspaceId, accountId, streamId, userId } = c.req.valid("param");
    const body = c.req.valid("json");
    return c.json(
      await removeAllocation(
        workspaceId,
        accountId,
        streamId,
        userId,
        body?.version,
      ),
      200,
    );
  })
  .openapi(listAbsencesRoute, async (c) =>
    c.json(
      await listAbsences(
        c.req.valid("param").workspaceId,
        c.req.valid("query"),
      ),
      200,
    ),
  )
  .openapi(createAbsenceRoute, async (c) => {
    const { workspaceId } = c.req.valid("param");
    const { userId: target, ...values } = c.req.valid("json");
    const self = c.get("userId");
    const userId = target === undefined ? self : target;
    if (userId !== self) await requireAssign(c);
    return c.json(
      await createAbsence(workspaceId, self, { ...values, userId }),
      201,
    );
  })
  .openapi(deleteAbsenceRoute, async (c) => {
    const { workspaceId, absenceId } = c.req.valid("param");
    const absence = await findAbsence(workspaceId, absenceId);
    if (absence.userId !== c.get("userId")) await requireAssign(c);
    return c.json(await deleteAbsence(workspaceId, absenceId), 200);
  });

async function requireAssign(c: Parameters<typeof hasWorkspacePermission>[0]) {
  if (!(await hasWorkspacePermission(c, { task: ["assign"] }))) {
    throw new HTTPException(403, {
      message: "Missing task:assign permission",
    });
  }
}

export default capacity;
