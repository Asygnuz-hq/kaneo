import { toClientCapacityView } from "../../capacity/engine/client-view";
import { computeAccount } from "../../capacity/engine/compute-account";
import { loadAccountInput } from "../../capacity/load-account-input";
import { assertClientAccountAccess } from "./assert-client-account-access";

// Vista en vivo: se calcula al pedirla y solo sale por el serializador allowlist.
async function getClientCapacity(clientAccountId: string, accountId: string) {
  const account = await assertClientAccountAccess(clientAccountId, accountId);
  const { input } = await loadAccountInput(account, null);
  return toClientCapacityView(input, computeAccount(input));
}

export default getClientCapacity;
