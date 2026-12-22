import db, { schema } from "../../database";
import { accessibleToClient } from "./assert-client-account-access";

async function listClientCapacity(clientAccountId: string) {
  return db
    .select({
      id: schema.capacityAccountTable.id,
      name: schema.capacityAccountTable.name,
      clientLabel: schema.capacityAccountTable.clientLabel,
    })
    .from(schema.capacityAccountTable)
    .where(accessibleToClient(clientAccountId))
    .orderBy(schema.capacityAccountTable.name);
}

export default listClientCapacity;
