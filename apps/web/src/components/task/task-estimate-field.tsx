import { useTranslation } from "react-i18next";
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { useUpdateTaskEstimate } from "@/hooks/mutations/task/use-update-task-estimate";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { hoursInputProps } from "@/lib/hours-input";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";

// ASYGNUZ: estimated effort in hours. Empty clears it. Saved when the field
// is committed (blur or Enter), not on every keystroke.
export function TaskEstimateField({ task }: { task: Task }) {
  const { t, i18n } = useTranslation();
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
      locale={i18n.resolvedLanguage}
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
          className="text-left"
          {...hoursInputProps(i18n.resolvedLanguage)}
          // Base UI commits on blur only; Enter should save too.
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span
          aria-hidden="true"
          className="flex items-center pe-2.5 text-muted-foreground text-xs"
        >
          {t("tasks:properties.estimateUnit")}
        </span>
      </NumberFieldGroup>
    </NumberField>
  );
}
