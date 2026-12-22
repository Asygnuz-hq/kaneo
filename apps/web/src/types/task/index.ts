import type { TaskRecurrence } from "./recurrence";

type TaskLabel = {
  id: string;
  name: string;
  color: string;
};

type TaskExternalLink = {
  id: string;
  taskId: string;
  integrationId: string | null;
  resourceType: string;
  externalId: string;
  url: string;
  title: string | null;
  metadata: Record<string, unknown> | null;
};

type TaskCustomFieldValue = {
  fieldId: string;
  value: string | null;
};

// ASYGNUZ: structured payload for issueType "requirement" / "story",
// carried on task.spec. `description` is regenerated from it server-side.
export type RequirementSpec = {
  context: string;
  traceabilityStatus:
    | "inicio"
    | "cotizacion"
    | "desarrollo"
    | "pruebas"
    | "finalizado"
    | "bloqueado";
  plannedPct: number;
  implementationPhase: string;
  platform: string;
  changeType: string;
};

export type StorySpec = {
  como: string;
  quiero: string;
  para: string;
  asIs: string;
  toBe: string;
  acceptanceCriteria: string;
  businessRules: string;
  functionalRequirements: string;
  definitionOfDone: string;
};

type Task = {
  id: string;
  title: string;
  number: number | null;
  description: string | null;
  descriptionDeferred?: boolean;
  status: string;
  priority: string | null;
  issueType?: string | null;
  // Structured payload for "requirement" / "story" issue types. Left as
  // unknown (matching the API's z.unknown() response field); the spec
  // editor narrows it to RequirementSpec / StorySpec by issueType.
  spec?: unknown;
  // Requirement tasks only: % of child stories in a final column.
  executedPct?: number | null;
  sprintId?: string | null;
  startDate: string | null;
  dueDate: string | null;
  recurrence?: TaskRecurrence | null;
  // ASYGNUZ: the task is blocked, waiting on something external.
  isBlocked?: boolean;
  isMilestone?: boolean;
  // ASYGNUZ: estimated effort in hours; capacity reads it live.
  estimatedHours?: number | null;
  position: number | null;
  createdAt: string;
  updatedAt?: string;
  userId: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeImage?: string | null;
  assignees?: { id: string; name: string | null; image: string | null }[];
  // ASYGNUZ: personas sin cuenta de Kaneo marcadas como responsables de la
  // tarea -- ver el comentario en apps/api/.../database/schema.ts.
  externalAssignees?: { id: string; name: string }[];
  projectId: string;
  columnId?: string | null;
  isSubtask?: boolean;
  subtaskCounts?: { completed: number; total: number };
  labels?: TaskLabel[];
  externalLinks?: TaskExternalLink[];
  customFieldValues?: TaskCustomFieldValue[];
  // ASYGNUZ: solo no nulo si la tarea nació como ticket del portal de
  // cliente (Service Desk fase 2).
  requestedByClientId?: string | null;
  requestedByClientName?: string | null;
  requestedByClientEmail?: string | null;
};

export default Task;
