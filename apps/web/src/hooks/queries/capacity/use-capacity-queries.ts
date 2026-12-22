import { useQuery } from "@tanstack/react-query";
import {
  getClientView,
  getLiveAccount,
  listAccounts,
} from "@/fetchers/capacity/accounts";

export const capacityKeys = {
  accounts: (workspaceId: string) =>
    ["capacity", "accounts", workspaceId] as const,
  account: (workspaceId: string, accountId: string) =>
    ["capacity", "account", workspaceId, accountId] as const,
  clientView: (workspaceId: string, accountId: string) =>
    ["capacity", "client-view", workspaceId, accountId] as const,
};

export function useCapacityAccounts(workspaceId: string) {
  return useQuery({
    queryKey: capacityKeys.accounts(workspaceId),
    queryFn: () => listAccounts(workspaceId),
    enabled: !!workspaceId,
  });
}

export function useLiveAccount(workspaceId: string, accountId: string) {
  return useQuery({
    queryKey: capacityKeys.account(workspaceId, accountId),
    queryFn: () => getLiveAccount(workspaceId, accountId),
    enabled: !!workspaceId && !!accountId,
  });
}

export function useCapacityClientView(
  workspaceId: string,
  accountId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: capacityKeys.clientView(workspaceId, accountId),
    queryFn: () => getClientView(workspaceId, accountId),
    enabled: enabled && !!workspaceId && !!accountId,
  });
}
