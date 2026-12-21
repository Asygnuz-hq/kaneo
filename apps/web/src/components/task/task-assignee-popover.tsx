import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OptionMenu } from "@/components/common/option-menu/option-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAddTaskAssignee } from "@/hooks/mutations/task/use-add-task-assignee";
import { useRemoveTaskAssignee } from "@/hooks/mutations/task/use-remove-task-assignee";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";
import { assigneeMenuOptions } from "./menus/assignee-menu-options";

type TaskAssigneePopoverProps = {
  task: Task;
  workspaceId: string;
  children: React.ReactNode;
};

export default function TaskAssigneePopover({
  task,
  workspaceId,
  children,
}: TaskAssigneePopoverProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { mutateAsync: addTaskAssignee } = useAddTaskAssignee();
  const { mutateAsync: removeTaskAssignee } = useRemoveTaskAssignee();
  const { data: members = [] } = useGetProjectMembers({
    workspaceId,
    projectId: task.projectId,
  });
  const { canAssignTasks } = useWorkspacePermission();

  if (!canAssignTasks()) return <>{children}</>;

  // ASYGNUZ: several assignees per task -- selecting a member toggles them and
  // keeps the menu open so more can be added or removed.
  const assignedIds = new Set(task.assignees?.map(({ id }) => id));
  if (assignedIds.size === 0 && task.userId) assignedIds.add(task.userId);

  const toggleAssignee = async (userId: string) => {
    const variables = { taskId: task.id, userId, projectId: task.projectId };
    try {
      if (task.assignees?.some(({ id }) => id === userId)) {
        await removeTaskAssignee(variables);
      } else {
        await addTaskAssignee(variables);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.assignee.updateError"),
      );
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-60 p-0" align="start">
        <OptionMenu
          label={t("tasks:assignee.label")}
          placeholder={t("tasks:bulk.assigneePlaceholder")}
          options={assigneeMenuOptions(members, undefined, "")
            .slice(1)
            .map((option) => ({
              ...option,
              selected: assignedIds.has(option.value),
            }))}
          onSelect={toggleAssignee}
        />
      </PopoverContent>
    </Popover>
  );
}
