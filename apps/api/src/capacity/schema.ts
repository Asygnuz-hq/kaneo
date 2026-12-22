import { z } from "../openapi";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "Invalid date")
  .openapi({ type: "string", format: "date" });

const hours = z.number().min(0).max(24);
const kind = z.enum(["service", "management", "project"]);
// Optimistic concurrency: when sent, a stale value is rejected with 409.
const expectedVersion = z.number().int().min(1).optional();

export const workspaceParam = z.object({ workspaceId: z.string() });
export const accountParam = workspaceParam.extend({ accountId: z.string() });
export const memberParam = accountParam.extend({ userId: z.string() });
export const streamParam = accountParam.extend({ streamId: z.string() });
export const allocationParam = streamParam.extend({ userId: z.string() });
export const absenceParam = workspaceParam.extend({ absenceId: z.string() });

const accountFields = {
  name: z.string().trim().min(1).max(200),
  clientLabel: z.string().max(200).nullable(),
  hoursPerDay: z.number().gt(0).max(24),
  reservePct: z.number().min(0).max(100),
  eveFactor: z.number().min(0).max(1),
  cycleStart: isoDate.nullable(),
  cycleEnd: isoDate.nullable(),
  clientPending: z.string().max(5000).nullable(),
  internalNotes: z.string().max(10000).nullable(),
  visibleToClient: z.boolean(),
};

export const createAccountBody = z.object({
  ...accountFields,
  clientLabel: accountFields.clientLabel.optional(),
  hoursPerDay: accountFields.hoursPerDay.optional(),
  reservePct: accountFields.reservePct.optional(),
  eveFactor: accountFields.eveFactor.optional(),
  cycleStart: accountFields.cycleStart.optional(),
  cycleEnd: accountFields.cycleEnd.optional(),
  clientPending: accountFields.clientPending.optional(),
  internalNotes: accountFields.internalNotes.optional(),
  visibleToClient: accountFields.visibleToClient.optional(),
});

export const updateAccountBody = createAccountBody.partial().extend({
  version: z.number().int().min(1),
  // true hides the account from the list; false restores it.
  archived: z.boolean().optional(),
});

export const memberBody = z.object({
  roleLabel: z.string().max(100).nullable().optional(),
  dailyHours: hours.nullable().optional(),
  hoursTbc: z.boolean().optional(),
  allocationTbc: z.boolean().optional(),
  noReserve: z.boolean().optional(),
  note: z.string().max(5000).nullable().optional(),
  version: expectedVersion,
});

export const versionBody = z.object({ version: expectedVersion });

const streamFields = {
  projectId: z.string().nullable().optional(),
  name: z.string().trim().min(1).max(200),
  kind,
  businessUnits: z.array(z.string().trim().min(1).max(100)).max(20),
  apps: z.string().max(500).nullable(),
  startDate: isoDate.nullable(),
  endDate: isoDate.nullable(),
  projectedEnd: isoDate.nullable(),
  projectedEndNote: z.string().max(500).nullable(),
  color: z.string().max(32).nullable(),
  position: z.number().int().min(0),
};

export const createStreamBody = z.object({
  name: streamFields.name,
  kind: streamFields.kind,
  projectId: streamFields.projectId,
  businessUnits: streamFields.businessUnits.optional(),
  apps: streamFields.apps.optional(),
  startDate: streamFields.startDate.optional(),
  endDate: streamFields.endDate.optional(),
  projectedEnd: streamFields.projectedEnd.optional(),
  projectedEndNote: streamFields.projectedEndNote.optional(),
  color: streamFields.color.optional(),
  position: streamFields.position.optional(),
  version: expectedVersion,
});

export const updateStreamBody = createStreamBody.partial();

export const allocationBody = z.object({
  hoursPerDay: z.number().gt(0).max(24),
  version: expectedVersion,
});

export const absencesQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const createAbsenceBody = z.object({
  // Omitted = the caller. null = the whole team.
  userId: z.string().nullable().optional(),
  startDate: isoDate,
  endDate: isoDate,
  kind: z.enum(["absence", "holiday", "eve"]).default("absence"),
  factor: z.number().min(0).max(1).nullable().optional(),
  name: z.string().max(200).nullable().optional(),
});

export const projectCapacityParam = z.object({ projectId: z.string() });
export const projectCapacityQuery = z.object({
  weeks: z.coerce.number().int().min(1).max(26).default(6),
});
