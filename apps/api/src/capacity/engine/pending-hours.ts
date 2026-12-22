export type OpenTask = {
  streamId: string;
  estimatedHours: number | null;
  /** 0..1, derived from the task's column. */
  progress: number;
  assigneeIds: string[];
  dueDate?: string | null;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Progress of a task from its column. Columns are ordered left to right; the
 * first is 0 %, a final column is 100 %, those in between grow linearly.
 * (Placeholder for explicit column phases: swap this function, not callers.)
 */
export function progressFromColumn(col: {
  index: number;
  count: number;
  isFinal: boolean;
}): number {
  if (col.isFinal) return 1;
  if (col.count <= 1) return 0;
  return clamp01(col.index / (col.count - 1));
}

/** estimated x (1 - progress); a task with no estimate has no pending hours. */
export const pendingHours = (estimated: number | null, progress: number) =>
  Math.max(0, estimated ?? 0) * (1 - clamp01(progress));

export type PendingLoad = {
  perStreamUser: { streamId: string; userId: string; hours: number }[];
  unassigned: { streamId: string; hours: number }[];
  withoutEstimate: { streamId: string; count: number }[];
  /** Total estimated and pending hours per stream, for progress. */
  totals: { streamId: string; estimated: number; pending: number }[];
};

/** Pending hours split evenly (/n) among each task's assignees. */
export function aggregatePending(tasks: OpenTask[]): PendingLoad {
  const user = new Map<
    string,
    { streamId: string; userId: string; hours: number }
  >();
  const unassigned = new Map<string, number>();
  const noEst = new Map<string, number>();
  const totals = new Map<string, { estimated: number; pending: number }>();
  for (const t of tasks) {
    const tot = totals.get(t.streamId) ?? { estimated: 0, pending: 0 };
    totals.set(t.streamId, tot);
    if (t.estimatedHours === null || t.estimatedHours <= 0) {
      noEst.set(t.streamId, (noEst.get(t.streamId) ?? 0) + 1);
      continue;
    }
    const h = pendingHours(t.estimatedHours, t.progress);
    tot.estimated += t.estimatedHours;
    tot.pending += h;
    const ids = [...new Set(t.assigneeIds)];
    if (ids.length === 0) {
      unassigned.set(t.streamId, (unassigned.get(t.streamId) ?? 0) + h);
      continue;
    }
    for (const id of ids) {
      const k = `${t.streamId}\u0000${id}`;
      const cur = user.get(k) ?? { streamId: t.streamId, userId: id, hours: 0 };
      cur.hours += h / ids.length;
      user.set(k, cur);
    }
  }
  return {
    perStreamUser: [...user.values()],
    unassigned: [...unassigned].map(([streamId, hours]) => ({
      streamId,
      hours,
    })),
    withoutEstimate: [...noEst].map(([streamId, count]) => ({
      streamId,
      count,
    })),
    totals: [...totals].map(([streamId, v]) => ({ streamId, ...v })),
  };
}
