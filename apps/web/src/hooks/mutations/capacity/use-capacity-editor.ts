import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { updateAccount } from "@/fetchers/capacity/accounts";
import type { UpdateAccountBody } from "@/fetchers/capacity/accounts";
import * as parts from "@/fetchers/capacity/parts";
import {
  capacityKeys,
  type useLiveAccount,
} from "@/hooks/queries/capacity/use-capacity-queries";
import { HttpError } from "@/lib/http-error";
import { toast } from "@/lib/toast";

type Live = NonNullable<ReturnType<typeof useLiveAccount>["data"]>;
type Step = (version: number) => Promise<unknown>;

/**
 * Every change to an account carries the version the screen was built from.
 * Changes run one at a time (same mutation scope), each reading the latest
 * version from the cache once its turn comes. A 409 means someone else changed
 * the account first: we reload it and say so instead of overwriting it.
 */
export function useCapacityEditor(workspaceId: string, accountId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const key = capacityKeys.account(workspaceId, accountId);
  const [conflict, setConflict] = useState(false);
  const scope = { workspaceId, accountId };

  const mutation = useMutation({
    scope: { id: `capacity-account:${accountId}` },
    mutationFn: (step: Step) => {
      const version = queryClient.getQueryData<Live>(key)?.account.version;
      if (version === undefined) throw new Error("Account not loaded");
      return step(version);
    },
    onSuccess: () => {
      setConflict(false);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({
          queryKey: capacityKeys.clientView(workspaceId, accountId),
        }),
      ]);
    },
    onError: (error) => {
      if (error instanceof HttpError && error.status === 409) {
        setConflict(true);
        toast.error(t("capacity:conflict.title"));
      } else {
        toast.error(error instanceof Error ? error.message : String(error));
      }
      return queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const run = useCallback(
    (step: Step) =>
      mutation.mutateAsync(step).then(
        () => true,
        () => false,
      ),
    [mutation],
  );

  return {
    conflict,
    dismissConflict: () => setConflict(false),
    isSaving: mutation.isPending,
    saveAccount: (patch: Omit<UpdateAccountBody, "version">) =>
      run((version) =>
        updateAccount(workspaceId, accountId, { ...patch, version }),
      ),
    saveMember: (userId: string, body: Omit<parts.MemberBody, "version">) =>
      run((version) => parts.upsertMember(scope, userId, { ...body, version })),
    removeMember: (userId: string) =>
      run((version) => parts.removeMember(scope, userId, version)),
    createStream: (body: Omit<parts.CreateStreamBody, "version">) =>
      run((version) => parts.createStream(scope, { ...body, version })),
    saveStream: (
      streamId: string,
      body: Omit<parts.UpdateStreamBody, "version">,
    ) =>
      run((version) =>
        parts.updateStream(scope, streamId, { ...body, version }),
      ),
    removeStream: (streamId: string) =>
      run((version) => parts.deleteStream(scope, streamId, version)),
    /** 0 (or empty) removes the allocation. */
    setCell: (streamId: string, userId: string, hoursPerDay: number) =>
      run((version) =>
        hoursPerDay > 0
          ? parts.setAllocation(scope, streamId, userId, hoursPerDay, version)
          : parts.removeAllocation(scope, streamId, userId, version),
      ),
  };
}
