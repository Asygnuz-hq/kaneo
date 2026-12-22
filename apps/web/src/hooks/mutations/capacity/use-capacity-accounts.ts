import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createAccount, updateAccount } from "@/fetchers/capacity/accounts";
import { capacityKeys } from "@/hooks/queries/capacity/use-capacity-queries";

export function useCreateCapacityAccount(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createAccount(workspaceId, { name }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: capacityKeys.accounts(workspaceId),
      }),
  });
}

export function useArchiveCapacityAccount(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (account: { id: string; version: number }) =>
      updateAccount(workspaceId, account.id, {
        version: account.version,
        archived: true,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: capacityKeys.accounts(workspaceId),
      }),
  });
}
