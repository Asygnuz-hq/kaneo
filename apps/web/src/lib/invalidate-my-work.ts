import type { QueryClient } from "@tanstack/react-query";

// The sidebar count, Home and My tasks read the caller's assigned tasks across
// projects, so any task change can move them even though no board cache does.
// Capacity accounts and board capacity tabs read estimates, columns and
// assignees live, so they follow the same changes.
export function invalidateMyWork(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["assigned-tasks"] });
  void queryClient.invalidateQueries({ queryKey: ["workspace-activity"] });
  void queryClient.invalidateQueries({ queryKey: ["capacity"] });
}
