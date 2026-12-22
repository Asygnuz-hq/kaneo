import { and, eq, gte, lte } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db from "../../database";
import {
  workspaceAbsenceTable,
  workspaceUserTable,
} from "../../database/schema";
import { publishEvent } from "../../events";

export async function listAbsences(
  workspaceId: string,
  range: { from?: string; to?: string },
) {
  return db
    .select()
    .from(workspaceAbsenceTable)
    .where(
      and(
        eq(workspaceAbsenceTable.workspaceId, workspaceId),
        // Overlap with [from, to].
        range.to ? lte(workspaceAbsenceTable.startDate, range.to) : undefined,
        range.from ? gte(workspaceAbsenceTable.endDate, range.from) : undefined,
      ),
    )
    .orderBy(workspaceAbsenceTable.startDate);
}

export async function createAbsence(
  workspaceId: string,
  createdBy: string,
  values: Omit<typeof workspaceAbsenceTable.$inferInsert, "workspaceId">,
) {
  if (values.endDate < values.startDate) {
    throw new HTTPException(400, {
      message: "endDate must not be before startDate",
    });
  }
  // Team-wide days are holidays or eves; a personal absence has a person.
  if (values.kind !== "absence" && values.userId) {
    throw new HTTPException(400, {
      message: "Holidays and eves apply to the whole team",
    });
  }
  if (values.userId) {
    const [member] = await db
      .select({ id: workspaceUserTable.id })
      .from(workspaceUserTable)
      .where(
        and(
          eq(workspaceUserTable.workspaceId, workspaceId),
          eq(workspaceUserTable.userId, values.userId),
        ),
      );
    if (!member) {
      throw new HTTPException(400, {
        message: "User is not a member of the workspace",
      });
    }
  }
  const [row] = await db
    .insert(workspaceAbsenceTable)
    .values({ ...values, workspaceId, createdBy })
    .returning();
  if (!row) throw new HTTPException(500, { message: "Failed to save" });
  await publishEvent("capacity.absence_changed", { workspaceId });
  return row;
}

export async function findAbsence(workspaceId: string, absenceId: string) {
  const [row] = await db
    .select()
    .from(workspaceAbsenceTable)
    .where(
      and(
        eq(workspaceAbsenceTable.id, absenceId),
        eq(workspaceAbsenceTable.workspaceId, workspaceId),
      ),
    );
  if (!row) throw new HTTPException(404, { message: "Absence not found" });
  return row;
}

export async function deleteAbsence(workspaceId: string, absenceId: string) {
  await db
    .delete(workspaceAbsenceTable)
    .where(eq(workspaceAbsenceTable.id, absenceId));
  await publishEvent("capacity.absence_changed", { workspaceId });
  return { id: absenceId };
}
