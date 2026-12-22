import { and, eq, exists, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import db, { schema } from "../../database";

// ASYGNUZ: la cuenta de capacidad es visible para el cliente solo si el equipo
// la publicó (visible_to_client), no está archivada y el cliente tiene acceso a
// algún proyecto enlazado a uno de sus frentes.
export async function assertClientAccountAccess(
  clientAccountId: string,
  accountId: string,
) {
  const [account] = await db
    .select()
    .from(schema.capacityAccountTable)
    .where(
      and(
        eq(schema.capacityAccountTable.id, accountId),
        accessibleToClient(clientAccountId),
      ),
    )
    .limit(1);

  if (!account) {
    // 404, no 403: no revelar si la cuenta existe.
    throw new HTTPException(404, { message: "Not found" });
  }
  return account;
}

export function accessibleToClient(clientAccountId: string) {
  return and(
    eq(schema.capacityAccountTable.visibleToClient, true),
    isNull(schema.capacityAccountTable.archivedAt),
    exists(
      db
        .select({ id: schema.capacityStreamTable.id })
        .from(schema.capacityStreamTable)
        .innerJoin(
          schema.clientProjectAccessTable,
          eq(
            schema.clientProjectAccessTable.projectId,
            schema.capacityStreamTable.projectId,
          ),
        )
        .where(
          and(
            eq(
              schema.capacityStreamTable.accountId,
              schema.capacityAccountTable.id,
            ),
            eq(
              schema.clientProjectAccessTable.clientAccountId,
              clientAccountId,
            ),
          ),
        ),
    ),
  );
}
