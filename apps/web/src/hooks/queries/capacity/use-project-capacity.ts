import { useQuery } from "@tanstack/react-query";
import { getProjectCapacity } from "@/fetchers/capacity/project-capacity";

export function useProjectCapacity(projectId: string, weeks = 6) {
  return useQuery({
    queryKey: ["capacity", "project", projectId, weeks],
    queryFn: () => getProjectCapacity(projectId, weeks),
    enabled: !!projectId,
  });
}
