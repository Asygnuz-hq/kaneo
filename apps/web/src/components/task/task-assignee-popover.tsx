import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OptionMenu } from "@/components/common/option-menu/option-menu";
import type { OptionMenuItem } from "@/components/common/option-menu/option-menu-item";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import useCreateExternalContact from "@/hooks/mutations/external-contact/use-create-external-contact";
import { useAddTaskAssignee } from "@/hooks/mutations/task/use-add-task-assignee";
import { useAddTaskExternalAssignee } from "@/hooks/mutations/task/use-add-task-external-assignee";
import { useRemoveTaskAssignee } from "@/hooks/mutations/task/use-remove-task-assignee";
import { useRemoveTaskExternalAssignee } from "@/hooks/mutations/task/use-remove-task-external-assignee";
import { useGetExternalContacts } from "@/hooks/queries/external-contact/use-get-external-contacts";
import useGetProjectMembers from "@/hooks/queries/workspace-users/use-get-project-members";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { getInitials } from "@/lib/get-initials";
import { toast } from "@/lib/toast";
import type Task from "@/types/task";
import { assigneeMenuOptions } from "./menus/assignee-menu-options";

const EXTERNAL_PREFIX = "external:";
const NEW_CONTACT = "new-external-contact";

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
  const { mutateAsync: addTaskExternalAssignee } = useAddTaskExternalAssignee();
  const { mutateAsync: removeTaskExternalAssignee } =
    useRemoveTaskExternalAssignee();
  const { mutateAsync: createExternalContact } = useCreateExternalContact();
  const { data: externalContacts = [] } = useGetExternalContacts(workspaceId);
  const [query, setQuery] = useState("");
  const { canAssignTasks, canManageWorkspace } = useWorkspacePermission();

  if (!canAssignTasks()) return <>{children}</>;

  // ASYGNUZ: several assignees per task -- selecting a member toggles them and
  // keeps the menu open so more can be added or removed.
  const assignedIds = new Set(task.assignees?.map(({ id }) => id));
  if (assignedIds.size === 0 && task.userId) assignedIds.add(task.userId);

  // ASYGNUZ: external contacts (people without an account) are assignees too.
  // Their option values are prefixed so they never collide with user ids.
  const assignedContactIds = new Set(
    task.externalAssignees?.map(({ id }) => id),
  );
  const newContactName = query.trim();
  const canAddContact =
    canManageWorkspace() &&
    newContactName !== "" &&
    !externalContacts.some(
      ({ name }) => name.toLowerCase() === newContactName.toLowerCase(),
    );

  const toggleAssignee = async (value: string) => {
    const variables = { taskId: task.id, projectId: task.projectId };
    try {
      if (value === NEW_CONTACT) {
        const contact = await createExternalContact({
          workspaceId,
          name: newContactName,
        });
        await addTaskExternalAssignee({
          ...variables,
          externalContactId: contact.id,
        });
      } else if (value.startsWith(EXTERNAL_PREFIX)) {
        const externalContactId = value.slice(EXTERNAL_PREFIX.length);
        if (assignedContactIds.has(externalContactId)) {
          await removeTaskExternalAssignee({ ...variables, externalContactId });
        } else {
          await addTaskExternalAssignee({ ...variables, externalContactId });
        }
      } else if (task.assignees?.some(({ id }) => id === value)) {
        await removeTaskAssignee({ ...variables, userId: value });
      } else {
        await addTaskAssignee({ ...variables, userId: value });
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("tasks:popover.assignee.updateError"),
      );
    }
  };

  const contactOptions: OptionMenuItem[] = externalContacts.map((contact) => ({
    value: `${EXTERNAL_PREFIX}${contact.id}`,
    label: contact.name,
    icon: (
      <Avatar className="size-4 border border-dashed border-muted-foreground/60">
        <AvatarFallback className="bg-muted text-[8px]">
          {getInitials(contact.name)}
        </AvatarFallback>
      </Avatar>
    ),
    selected: assignedContactIds.has(contact.id),
  }));
  if (canAddContact) {
    contactOptions.push({
      value: NEW_CONTACT,
      label: t("tasks:popover.assignee.addExternalContact", {
        name: newContactName,
      }),
      pinned: true,
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-60 p-0" align="start">
        <OptionMenu
          label={t("tasks:assignee.label")}
          placeholder={t("tasks:bulk.assigneePlaceholder")}
          options={[
            ...assigneeMenuOptions(members, undefined, "")
              .slice(1)
              .map((option) => ({
                ...option,
                selected: assignedIds.has(option.value),
              })),
            ...contactOptions,
          ]}
          onQueryChange={setQuery}
          onSelect={toggleAssignee}
        />
      </PopoverContent>
    </Popover>
  );
}
