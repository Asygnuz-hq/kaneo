import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type CreateAbsenceBody,
  createAbsence,
  deleteAbsence,
} from "@/fetchers/capacity/absences";
import { absenceKeys } from "@/hooks/queries/capacity/use-absences";

// Absences change every account's calculation in the workspace.
function useRefresh(workspaceId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: absenceKeys.all(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: ["capacity", "account"] }),
      queryClient.invalidateQueries({ queryKey: ["capacity", "client-view"] }),
    ]);
}

export function useCreateAbsence(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (body: CreateAbsenceBody) => createAbsence(workspaceId, body),
    onSuccess: refresh,
  });
}

export function useDeleteAbsence(workspaceId: string) {
  const refresh = useRefresh(workspaceId);
  return useMutation({
    mutationFn: (absenceId: string) => deleteAbsence(workspaceId, absenceId),
    onSuccess: refresh,
  });
}
