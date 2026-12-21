import { sql } from "drizzle-orm";
import { columnTable, taskTable } from "../database/schema";

// completedAt is recalculated on every column change, never accumulated:
// entering a final column keeps an existing stamp or sets "now", leaving
// one clears it. Resolved in SQL so a batch mixing open and closed tasks
// under one target column (bulk status update) stays correct per row.
export function completedAtForColumn(columnId: string | null) {
  if (!columnId) return null;
  return sql`CASE WHEN EXISTS (SELECT 1 FROM ${columnTable} WHERE ${columnTable.id} = ${columnId} AND ${columnTable.isFinal}) THEN coalesce(${taskTable.completedAt}, now()) ELSE NULL END`;
}
