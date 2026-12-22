import { responseTimestamp, z } from "../openapi";

const light = z.enum(["green", "amber", "red"]);
const kind = z.enum(["service", "management", "project"]);
// Non-finite ratios (work with no capacity) serialize as null; read `light`.
const ratio = z.number().nullable();

export const accountSchema = z
  .object({
    id: z.string(),
    workspaceId: z.string(),
    name: z.string(),
    clientLabel: z.string().nullable(),
    hoursPerDay: z.number(),
    reservePct: z.number(),
    eveFactor: z.number(),
    cycleStart: z.string().nullable(),
    cycleEnd: z.string().nullable(),
    clientPending: z.string().nullable(),
    internalNotes: z.string().nullable(),
    visibleToClient: z.boolean(),
    version: z.number(),
    archivedAt: responseTimestamp.nullable(),
    createdAt: responseTimestamp,
    updatedAt: responseTimestamp,
  })
  .openapi("CapacityAccount");

export const accountListSchema = z.array(accountSchema);

export const accountMemberSchema = z
  .object({
    userId: z.string(),
    name: z.string(),
    roleLabel: z.string().nullable(),
    dailyHours: z.number().nullable(),
    hoursTbc: z.boolean(),
    allocationTbc: z.boolean(),
    noReserve: z.boolean(),
    note: z.string().nullable(),
  })
  .openapi("CapacityAccountMember");

export const streamSchema = z
  .object({
    id: z.string(),
    projectId: z.string().nullable(),
    projectName: z.string().nullable(),
    name: z.string(),
    kind,
    businessUnits: z.array(z.string()),
    apps: z.string().nullable(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
    projectedEnd: z.string().nullable(),
    projectedEndNote: z.string().nullable(),
    color: z.string().nullable(),
    position: z.number(),
  })
  .openapi("CapacityStream");

const allocationSchema = z.object({
  streamId: z.string(),
  userId: z.string(),
  hoursPerDay: z.number(),
});

const personResult = z.object({
  userId: z.string(),
  jornada: z.number(),
  reserveH: z.number(),
  supportH: z.number(),
  projectH: z.number(),
  assignedH: z.number(),
  freeH: z.number(),
  overloadH: z.number(),
  unassignedH: z.number(),
  segments: z.array(
    z.object({ streamId: z.string(), kind, hours: z.number() }),
  ),
  netCycleH: z.number(),
  occupiedCycleH: z.number(),
  extraCycleH: z.number(),
  util: ratio,
  light,
});

const streamResult = z.object({
  id: z.string(),
  hoursPerDay: z.number(),
  quotaH: z.number(),
  pendingH: z.number(),
  coveredH: z.number(),
  extraH: z.number(),
  unassignedPendingH: z.number(),
  tasksWithoutEstimate: z.number(),
  progressPct: z.number().nullable(),
  util: ratio,
  cycle: z.object({
    start: z.string(),
    end: z.string(),
    ownDates: z.boolean(),
    projectedEnd: z.string().nullable(),
    late: z.boolean(),
    lateDays: z.number(),
  }),
  light,
});

const calculatedSchema = z.object({
  cycle: z.object({
    start: z.string(),
    end: z.string(),
    factorDays: z.number(),
  }),
  people: z.array(personResult),
  streams: z.array(streamResult),
  totals: z.object({
    capacityH: z.number(),
    reserveH: z.number(),
    freeH: z.number(),
    overloadH: z.number(),
    byKind: z.object({
      service: z.number(),
      management: z.number(),
      project: z.number(),
    }),
    util: ratio,
    light,
  }),
  pending: z.array(
    z.object({
      code: z.string(),
      audience: z.enum(["client", "internal"]),
      subjects: z.array(z.string()),
      hours: z.number().optional(),
    }),
  ),
});

export const liveAccountSchema = z
  .object({
    account: accountSchema,
    members: z.array(accountMemberSchema),
    streams: z.array(streamSchema),
    allocations: z.array(allocationSchema),
    calculated: calculatedSchema,
    // Holidays and eves inside the cycle (weekends are implied).
    calendarDays: z.array(
      z.object({
        date: z.string(),
        name: z.string(),
        code: z.string().nullable(),
        factor: z.number(),
      }),
    ),
    // Internal only: logged time per person inside the cycle.
    actualHours: z.array(z.object({ userId: z.string(), hours: z.number() })),
    blockedTasks: z.array(
      z.object({ streamId: z.string(), count: z.number() }),
    ),
  })
  .openapi("CapacityAccountLive");

export const clientViewSchema = z
  .object({
    name: z.string(),
    clientLabel: z.string().nullable(),
    cycle: z.object({ start: z.string(), end: z.string() }),
    people: z.array(
      z.object({
        name: z.string(),
        roleLabel: z.string().nullable(),
        hoursEstimated: z.boolean(),
        allocationProvisional: z.boolean(),
        dayH: z.number(),
        reserveH: z.number(),
        assignedH: z.number(),
        freeH: z.number(),
        segments: z.array(
          z.object({ stream: z.number(), kind, hours: z.number() }),
        ),
      }),
    ),
    streams: z.array(
      z.object({
        name: z.string(),
        kind,
        businessUnits: z.array(z.string()),
        apps: z.string().nullable(),
        startDate: z.string().nullable(),
        endDate: z.string().nullable(),
        projectedEnd: z.string().nullable(),
        projectedEndNote: z.string().nullable(),
        color: z.string().nullable(),
        hoursPerDay: z.number(),
        team: z.array(z.object({ person: z.number(), hours: z.number() })),
        progressPct: z.number().nullable(),
        late: z.boolean(),
      }),
    ),
    byKind: z.object({
      service: z.number(),
      management: z.number(),
      project: z.number(),
    }),
    unitGroups: z.array(
      z.object({
        scope: z.enum(["exclusive", "shared", "none"]),
        unit: z.string().nullable(),
        hoursPerDay: z.number(),
        streams: z.array(z.number()),
      }),
    ),
    milestones: z.array(
      z.object({
        stream: z.number(),
        title: z.string(),
        date: z.string(),
      }),
    ),
    totals: z.object({
      dayH: z.number(),
      reserveH: z.number(),
      freeH: z.number(),
    }),
    pending: z.array(
      z.object({
        code: z.string(),
        subjects: z.array(z.string()),
        hours: z.number().optional(),
      }),
    ),
  })
  .openapi("CapacityClientView");

// A change to the account or one of its parts: the new version to resend.
export const versionSchema = z
  .object({ version: z.number() })
  .openapi("CapacityVersion");

export const memberResultSchema = accountMemberSchema
  .extend({ version: z.number() })
  .openapi("CapacityMemberResult");

export const streamResultSchema = streamSchema
  .extend({ version: z.number() })
  .openapi("CapacityStreamResult");

export const allocationResultSchema = allocationSchema
  .extend({ version: z.number() })
  .openapi("CapacityAllocationResult");

export const absenceSchema = z
  .object({
    id: z.string(),
    workspaceId: z.string(),
    userId: z.string().nullable(),
    startDate: z.string(),
    endDate: z.string(),
    kind: z.enum(["absence", "holiday", "eve"]),
    factor: z.number().nullable(),
    name: z.string().nullable(),
    createdBy: z.string().nullable(),
    createdAt: responseTimestamp,
  })
  .openapi("WorkspaceAbsence");

export const absenceListSchema = z.array(absenceSchema);

export const removedSchema = z
  .object({ id: z.string() })
  .openapi("CapacityRemoved");

export const projectCapacitySchema = z
  .object({
    linked: z.boolean().openapi({
      description: "False when no capacity account links this project.",
    }),
    horizon: z.object({
      start: z.string(),
      end: z.string(),
      weeks: z.number(),
      workingDays: z.number(),
    }),
    people: z.array(
      z.object({
        userId: z.string(),
        name: z.string(),
        assignedH: z.number().openapi({
          description: "Hours agreed for this project over the horizon.",
        }),
        pendingH: z.number().openapi({
          description: "Estimated hours still open in this project.",
        }),
        otherH: z.number().openapi({
          description:
            "Hours the person gives to other streams in the horizon, aggregated.",
        }),
      }),
    ),
    unassignedPendingH: z.number(),
    tasksWithoutEstimate: z.number(),
  })
  .openapi("CapacityProjectView");
