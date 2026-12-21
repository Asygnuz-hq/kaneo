import { relations } from "drizzle-orm";
import {
  accountTable,
  activityReactionTable,
  activityTable,
  apikeyTable,
  assetTable,
  automationRuleTable,
  clientAccountTable,
  clientProjectAccessTable,
  clientSessionTable,
  columnTable,
  commentTable,
  customFieldDefinitionTable,
  customFieldTable,
  customFieldValueTable,
  docPageTable,
  externalContactTable,
  externalLinkTable,
  githubIntegrationTable,
  goalTable,
  goalTaskTable,
  integrationTable,
  invitationTable,
  labelTable,
  notificationTable,
  projectMemberTable,
  projectTable,
  recurringTaskTable,
  sessionTable,
  sprintTable,
  taskAssigneeTable,
  taskCustomFieldValueTable,
  taskExternalAssigneeTable,
  taskRelationTable,
  taskReminderSentTable,
  taskTable,
  taskTemplateTable,
  teamMemberTable,
  teamTable,
  timeEntryTable,
  userNotificationPreferenceTable,
  userNotificationWorkspaceProjectTable,
  userNotificationWorkspaceRuleTable,
  userTable,
  verificationTable,
  workflowRuleTable,
  workspaceRoleTable,
  workspaceTable,
  workspaceUserTable,
} from "./schema";

export const userTableRelations = relations(userTable, ({ many, one }) => ({
  sessions: many(sessionTable),
  accounts: many(accountTable),
  teamMembers: many(teamMemberTable),
  workspaceMemberships: many(workspaceUserTable),
  assignedTasks: many(taskTable),
  // ASYGNUZ
  taskAssignments: many(taskAssigneeTable),
  timeEntries: many(timeEntryTable),
  activities: many(activityTable),
  comments: many(commentTable),
  assets: many(assetTable),
  notifications: many(notificationTable),
  notificationPreference: one(userNotificationPreferenceTable),
  notificationWorkspaceRules: many(userNotificationWorkspaceRuleTable),
  sentInvitations: many(invitationTable),
  apikeys: many(apikeyTable),
}));

export const sessionTableRelations = relations(sessionTable, ({ one }) => ({
  user: one(userTable, {
    fields: [sessionTable.userId],
    references: [userTable.id],
  }),
}));

export const accountTableRelations = relations(accountTable, ({ one }) => ({
  user: one(userTable, {
    fields: [accountTable.userId],
    references: [userTable.id],
  }),
}));

export const verificationTableRelations = relations(
  verificationTable,
  () => ({}),
);

export const workspaceTableRelations = relations(
  workspaceTable,
  ({ many }) => ({
    teams: many(teamTable),
    members: many(workspaceUserTable),
    projects: many(projectTable),
    assets: many(assetTable),
    invitations: many(invitationTable),
    notificationWorkspaceRules: many(userNotificationWorkspaceRuleTable),
    // ASYGNUZ
    customFields: many(customFieldTable),
  }),
);

export const workspaceUserTableRelations = relations(
  workspaceUserTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [workspaceUserTable.workspaceId],
      references: [workspaceTable.id],
    }),
    user: one(userTable, {
      fields: [workspaceUserTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const projectTableRelations = relations(
  projectTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [projectTable.workspaceId],
      references: [workspaceTable.id],
    }),
    tasks: many(taskTable),
    assets: many(assetTable),
    columns: many(columnTable),
    workflowRules: many(workflowRuleTable),
    githubIntegration: many(githubIntegrationTable),
    integrations: many(integrationTable),
    notificationWorkspaceProjects: many(userNotificationWorkspaceProjectTable),
    // ASYGNUZ
    goals: many(goalTable),
    recurringTasks: many(recurringTaskTable),
    taskTemplates: many(taskTemplateTable),
    automationRules: many(automationRuleTable),
    members: many(projectMemberTable),
    sprints: many(sprintTable),
    clientAccess: many(clientProjectAccessTable),
    docPages: many(docPageTable),
  }),
);

export const columnTableRelations = relations(columnTable, ({ one, many }) => ({
  project: one(projectTable, {
    fields: [columnTable.projectId],
    references: [projectTable.id],
  }),
  tasks: many(taskTable),
  workflowRules: many(workflowRuleTable),
}));

export const workflowRuleTableRelations = relations(
  workflowRuleTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [workflowRuleTable.projectId],
      references: [projectTable.id],
    }),
    column: one(columnTable, {
      fields: [workflowRuleTable.columnId],
      references: [columnTable.id],
    }),
  }),
);

export const taskTableRelations = relations(taskTable, ({ one, many }) => ({
  project: one(projectTable, {
    fields: [taskTable.projectId],
    references: [projectTable.id],
  }),
  assignee: one(userTable, {
    fields: [taskTable.userId],
    references: [userTable.id],
  }),
  // ASYGNUZ
  assignees: many(taskAssigneeTable),
  column: one(columnTable, {
    fields: [taskTable.columnId],
    references: [columnTable.id],
  }),
  // ASYGNUZ
  sprint: one(sprintTable, {
    fields: [taskTable.sprintId],
    references: [sprintTable.id],
  }),
  timeEntries: many(timeEntryTable),
  activities: many(activityTable),
  comments: many(commentTable),
  assets: many(assetTable),
  labels: many(labelTable),
  externalLinks: many(externalLinkTable),
  // ASYGNUZ
  goalTasks: many(goalTaskTable),
  sourceRelations: many(taskRelationTable, { relationName: "sourceTask" }),
  targetRelations: many(taskRelationTable, { relationName: "targetTask" }),
  remindersSent: many(taskReminderSentTable),
  customFieldValues: many(customFieldValueTable),
  // ASYGNUZ: renamed from the fork's customFieldValues (upstream owns that key).
  taskCustomFieldValues: many(taskCustomFieldValueTable),
}));

export const timeEntryTableRelations = relations(timeEntryTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [timeEntryTable.taskId],
    references: [taskTable.id],
  }),
  user: one(userTable, {
    fields: [timeEntryTable.userId],
    references: [userTable.id],
  }),
}));

export const activityTableRelations = relations(activityTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [activityTable.taskId],
    references: [taskTable.id],
  }),
  user: one(userTable, {
    fields: [activityTable.userId],
    references: [userTable.id],
  }),
}));

export const assetTableRelations = relations(assetTable, ({ one }) => ({
  workspace: one(workspaceTable, {
    fields: [assetTable.workspaceId],
    references: [workspaceTable.id],
  }),
  project: one(projectTable, {
    fields: [assetTable.projectId],
    references: [projectTable.id],
  }),
  task: one(taskTable, {
    fields: [assetTable.taskId],
    references: [taskTable.id],
  }),
  activity: one(activityTable, {
    fields: [assetTable.activityId],
    references: [activityTable.id],
  }),
  creator: one(userTable, {
    fields: [assetTable.createdBy],
    references: [userTable.id],
  }),
}));

export const labelTableRelations = relations(labelTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [labelTable.taskId],
    references: [taskTable.id],
  }),
}));

export const notificationTableRelations = relations(
  notificationTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [notificationTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const userNotificationPreferenceTableRelations = relations(
  userNotificationPreferenceTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [userNotificationPreferenceTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const userNotificationWorkspaceRuleTableRelations = relations(
  userNotificationWorkspaceRuleTable,
  ({ one, many }) => ({
    user: one(userTable, {
      fields: [userNotificationWorkspaceRuleTable.userId],
      references: [userTable.id],
    }),
    workspace: one(workspaceTable, {
      fields: [userNotificationWorkspaceRuleTable.workspaceId],
      references: [workspaceTable.id],
    }),
    selectedProjects: many(userNotificationWorkspaceProjectTable),
  }),
);

export const userNotificationWorkspaceProjectTableRelations = relations(
  userNotificationWorkspaceProjectTable,
  ({ one }) => ({
    workspaceRule: one(userNotificationWorkspaceRuleTable, {
      fields: [
        userNotificationWorkspaceProjectTable.workspaceId,
        userNotificationWorkspaceProjectTable.workspaceRuleId,
      ],
      references: [
        userNotificationWorkspaceRuleTable.workspaceId,
        userNotificationWorkspaceRuleTable.id,
      ],
    }),
    project: one(projectTable, {
      fields: [
        userNotificationWorkspaceProjectTable.workspaceId,
        userNotificationWorkspaceProjectTable.projectId,
      ],
      references: [projectTable.workspaceId, projectTable.id],
    }),
  }),
);

export const githubIntegrationTableRelations = relations(
  githubIntegrationTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [githubIntegrationTable.projectId],
      references: [projectTable.id],
    }),
  }),
);

export const teamTableRelations = relations(teamTable, ({ one, many }) => ({
  workspace: one(workspaceTable, {
    fields: [teamTable.workspaceId],
    references: [workspaceTable.id],
  }),
  teamMembers: many(teamMemberTable),
}));

export const teamMemberTableRelations = relations(
  teamMemberTable,
  ({ one }) => ({
    team: one(teamTable, {
      fields: [teamMemberTable.teamId],
      references: [teamTable.id],
    }),
    user: one(userTable, {
      fields: [teamMemberTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const invitationTableRelations = relations(
  invitationTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [invitationTable.workspaceId],
      references: [workspaceTable.id],
    }),
    inviter: one(userTable, {
      fields: [invitationTable.inviterId],
      references: [userTable.id],
    }),
  }),
);

export const workspaceRoleTableRelations = relations(
  workspaceRoleTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [workspaceRoleTable.workspaceId],
      references: [workspaceTable.id],
    }),
  }),
);

export const apikeyTableRelations = relations(apikeyTable, ({ one }) => ({
  user: one(userTable, {
    fields: [apikeyTable.referenceId],
    references: [userTable.id],
  }),
}));

export const integrationTableRelations = relations(
  integrationTable,
  ({ one, many }) => ({
    project: one(projectTable, {
      fields: [integrationTable.projectId],
      references: [projectTable.id],
    }),
    externalLinks: many(externalLinkTable),
  }),
);

export const taskRelationTableRelations = relations(
  taskRelationTable,
  ({ one }) => ({
    sourceTask: one(taskTable, {
      fields: [taskRelationTable.sourceTaskId],
      references: [taskTable.id],
      relationName: "sourceTask",
    }),
    targetTask: one(taskTable, {
      fields: [taskRelationTable.targetTaskId],
      references: [taskTable.id],
      relationName: "targetTask",
    }),
  }),
);

export const externalLinkTableRelations = relations(
  externalLinkTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [externalLinkTable.taskId],
      references: [taskTable.id],
    }),
    integration: one(integrationTable, {
      fields: [externalLinkTable.integrationId],
      references: [integrationTable.id],
    }),
  }),
);

export const taskReminderSentTableRelations = relations(
  taskReminderSentTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [taskReminderSentTable.taskId],
      references: [taskTable.id],
    }),
  }),
);

export const commentTableRelations = relations(commentTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [commentTable.taskId],
    references: [taskTable.id],
  }),
  user: one(userTable, {
    fields: [commentTable.userId],
    references: [userTable.id],
  }),
}));

export const customFieldDefinitionTableRelations = relations(
  customFieldDefinitionTable,
  ({ one, many }) => ({
    project: one(projectTable, {
      fields: [customFieldDefinitionTable.projectId],
      references: [projectTable.id],
    }),
    values: many(customFieldValueTable),
  }),
);

export const customFieldValueTableRelations = relations(
  customFieldValueTable,
  ({ one }) => ({
    field: one(customFieldDefinitionTable, {
      fields: [customFieldValueTable.fieldId],
      references: [customFieldDefinitionTable.id],
    }),
    task: one(taskTable, {
      fields: [customFieldValueTable.taskId],
      references: [taskTable.id],
    }),
  }),
);

// ASYGNUZ: relaciones de las tablas del fork.

// ASYGNUZ: Scrum sprints for a project.
export const sprintTableRelations = relations(sprintTable, ({ one, many }) => ({
  project: one(projectTable, {
    fields: [sprintTable.projectId],
    references: [projectTable.id],
  }),
  tasks: many(taskTable),
}));
// ASYGNUZ: Service Desk -- external client accounts and their access.
export const clientAccountTableRelations = relations(
  clientAccountTable,
  ({ many }) => ({
    projectAccess: many(clientProjectAccessTable),
    sessions: many(clientSessionTable),
  }),
);
// ASYGNUZ
export const clientProjectAccessTableRelations = relations(
  clientProjectAccessTable,
  ({ one }) => ({
    clientAccount: one(clientAccountTable, {
      fields: [clientProjectAccessTable.clientAccountId],
      references: [clientAccountTable.id],
    }),
    project: one(projectTable, {
      fields: [clientProjectAccessTable.projectId],
      references: [projectTable.id],
    }),
    invitedBy: one(userTable, {
      fields: [clientProjectAccessTable.invitedByUserId],
      references: [userTable.id],
    }),
  }),
);
// ASYGNUZ
export const clientSessionTableRelations = relations(
  clientSessionTable,
  ({ one }) => ({
    clientAccount: one(clientAccountTable, {
      fields: [clientSessionTable.clientAccountId],
      references: [clientAccountTable.id],
    }),
  }),
);
// ASYGNUZ: quién tiene acceso explícito a un proyecto restringido. Ver
// project-member/utils/can-access-project.ts.
export const projectMemberTableRelations = relations(
  projectMemberTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [projectMemberTable.projectId],
      references: [projectTable.id],
    }),
    user: one(userTable, {
      fields: [projectMemberTable.userId],
      references: [userTable.id],
    }),
  }),
);
// ASYGNUZ
export const goalTableRelations = relations(goalTable, ({ one, many }) => ({
  project: one(projectTable, {
    fields: [goalTable.projectId],
    references: [projectTable.id],
  }),
  goalTasks: many(goalTaskTable),
}));
// ASYGNUZ
export const goalTaskTableRelations = relations(goalTaskTable, ({ one }) => ({
  goal: one(goalTable, {
    fields: [goalTaskTable.goalId],
    references: [goalTable.id],
  }),
  task: one(taskTable, {
    fields: [goalTaskTable.taskId],
    references: [taskTable.id],
  }),
}));
// ASYGNUZ
export const recurringTaskTableRelations = relations(
  recurringTaskTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [recurringTaskTable.projectId],
      references: [projectTable.id],
    }),
    assignee: one(userTable, {
      fields: [recurringTaskTable.assigneeId],
      references: [userTable.id],
    }),
  }),
);
// ASYGNUZ
export const taskTemplateTableRelations = relations(
  taskTemplateTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [taskTemplateTable.projectId],
      references: [projectTable.id],
    }),
  }),
);
// ASYGNUZ
export const automationRuleTableRelations = relations(
  automationRuleTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [automationRuleTable.projectId],
      references: [projectTable.id],
    }),
  }),
);
// ASYGNUZ
export const taskAssigneeTableRelations = relations(
  taskAssigneeTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [taskAssigneeTable.taskId],
      references: [taskTable.id],
    }),
    user: one(userTable, {
      fields: [taskAssigneeTable.userId],
      references: [userTable.id],
    }),
  }),
);
// ASYGNUZ
export const externalContactTableRelations = relations(
  externalContactTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [externalContactTable.workspaceId],
      references: [workspaceTable.id],
    }),
    taskAssignments: many(taskExternalAssigneeTable),
  }),
);
// ASYGNUZ
export const taskExternalAssigneeTableRelations = relations(
  taskExternalAssigneeTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [taskExternalAssigneeTable.taskId],
      references: [taskTable.id],
    }),
    externalContact: one(externalContactTable, {
      fields: [taskExternalAssigneeTable.externalContactId],
      references: [externalContactTable.id],
    }),
  }),
);
// ASYGNUZ
export const activityReactionTableRelations = relations(
  activityReactionTable,
  ({ one }) => ({
    activity: one(activityTable, {
      fields: [activityReactionTable.activityId],
      references: [activityTable.id],
    }),
    user: one(userTable, {
      fields: [activityReactionTable.userId],
      references: [userTable.id],
    }),
  }),
);
// ASYGNUZ: Campos Personalizados.
export const customFieldTableRelations = relations(
  customFieldTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [customFieldTable.workspaceId],
      references: [workspaceTable.id],
    }),
    values: many(taskCustomFieldValueTable),
  }),
);
// ASYGNUZ
export const taskCustomFieldValueTableRelations = relations(
  taskCustomFieldValueTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [taskCustomFieldValueTable.taskId],
      references: [taskTable.id],
    }),
    customField: one(customFieldTable, {
      fields: [taskCustomFieldValueTable.customFieldId],
      references: [customFieldTable.id],
    }),
  }),
);
// ASYGNUZ
export const docPageTableRelations = relations(
  docPageTable,
  ({ one, many }) => ({
    project: one(projectTable, {
      fields: [docPageTable.projectId],
      references: [projectTable.id],
    }),
    parent: one(docPageTable, {
      fields: [docPageTable.parentId],
      references: [docPageTable.id],
      relationName: "docPageParent",
    }),
    children: many(docPageTable, { relationName: "docPageParent" }),
    createdBy: one(userTable, {
      fields: [docPageTable.createdByUserId],
      references: [userTable.id],
    }),
    updatedBy: one(userTable, {
      fields: [docPageTable.updatedByUserId],
      references: [userTable.id],
    }),
  }),
);
