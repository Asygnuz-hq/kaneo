/**
 * Task hours first consume what is already assigned to the person on that
 * stream; only the excess is extra load. Spare is assigned time with no task.
 */
export function consumeAllocation(
  allocatedHours: number,
  pendingHours: number,
) {
  const covered = Math.min(allocatedHours, pendingHours);
  return {
    covered,
    extra: Math.max(0, pendingHours - allocatedHours),
    spare: Math.max(0, allocatedHours - pendingHours),
  };
}
