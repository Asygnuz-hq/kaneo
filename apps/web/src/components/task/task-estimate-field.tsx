import { useTranslation } from "react-i18next";
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { useUpdateTaskEstimate } from "@/hooks/mutations/task/use-update-task-estimate";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";

// ASYGNUZ: estimated effort in hours. Empty clears it. Saved when the field
// is committed (blur or Enter), not on every keystroke.
export function TaskEstimateField({ task }: { task: Task }) {
  const { t } = useTranslation();
  const { canUpdateTasks } = useWorkspacePermission();
  const { mutate, isPending } = useUpdateTaskEstimate();
  const current = task.estimatedHours ?? null;
  const label = t("tasks:properties.estimate");

  return (
    <NumberField
      // Follow reloads: remount when the saved value changes.
      key={current ?? "none"}
      size="sm"
      className="w-28 px-1"
      min={0}
      max={1000}
      step={0.5}
      defaultValue={current ?? undefined}
      disabled={isPending || !canUpdateTasks()}
      onValueCommitted={(value) => {
        if (value === current) return;
        mutate(
          {
            taskId: task.id,
            projectId: task.projectId,
            estimatedHours: value,
          },
          {
            onError: (error) =>
              toast.error(
                error instanceof Error
                  ? error.message
                  : t("tasks:properties.estimateError"),
              ),
          },
        );
      }}
    >
      <NumberFieldGroup>
        <NumberFieldInput
          aria-label={label}
          placeholder={t("tasks:properties.estimatePlaceholder")}
        />
      </NumberFieldGroup>
    </NumberField>
  );
}
