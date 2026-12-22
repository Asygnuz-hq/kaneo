import { useQuery } from "@tanstack/react-query";
import { listAbsences } from "@/fetchers/capacity/absences";

export const absenceKeys = {
  all: (workspaceId: string) => ["capacity", "absences", workspaceId] as const,
};

export function useAbsences(workspaceId: string, from: string, to: string) {
  return useQuery({
    queryKey: [...absenceKeys.all(workspaceId), from, to],
    queryFn: () => listAbsences(workspaceId, { from, to }),
    enabled: !!workspaceId,
  });
}
