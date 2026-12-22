import { useMutation, useQueryClient } from "@tanstack/react-query";
import updateTaskEstimate from "@/fetchers/task/update-task-estimate";

export function useUpdateTaskEstimate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      taskId,
      estimatedHours,
    }: {
      taskId: string;
      estimatedHours: number | null;
      projectId: string;
    }) => updateTaskEstimate(taskId, estimatedHours),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["task", variables.taskId] });
      queryClient.invalidateQueries({
        queryKey: ["tasks", variables.projectId],
      });
      // The board's capacity tab and every account read this live.
      queryClient.invalidateQueries({ queryKey: ["capacity"] });
    },
  });
}
