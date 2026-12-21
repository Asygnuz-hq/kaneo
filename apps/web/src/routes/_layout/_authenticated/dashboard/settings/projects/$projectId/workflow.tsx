import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import AutomationRuleEditor from "@/components/project/automation-rule-editor";
import { AutomationsSection } from "@/components/project/automations/automations-section";
import { ColumnList } from "@/components/project/columns/column-list";
import { AutosaveNote } from "@/components/settings/autosave-note";
import { SettingsPage } from "@/components/settings/settings-page";
import { SettingsSection } from "@/components/settings/settings-section";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/projects/$projectId/workflow",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const { projectId } = Route.useParams();
  const { workspace } = useWorkspacePermission();

  return (
    <>
      <PageTitle title={t("settings:projectWorkflow.pageTitle")} />
      <SettingsPage
        title={t("settings:projectWorkflow.title")}
        description={t("settings:projectWorkflow.subtitle")}
        actions={<AutosaveNote />}
      >
        <SettingsSection
          title={t("settings:projectWorkflow.columnsTitle")}
          description={t("settings:projectWorkflow.columnsDescription")}
        >
          <ColumnList projectId={projectId} />
        </SettingsSection>
        <SettingsSection
          title={t("settings:projectWorkflow.automationTitle")}
          description={t("settings:projectWorkflow.automationDescription")}
        >
          <AutomationsSection projectId={projectId} />
        </SettingsSection>
        {/* ASYGNUZ: motor propio de reglas, separado de las automatizaciones de integraciones */}
        <SettingsSection
          title={t("settings:automationRules.title")}
          description={t("settings:automationRules.subtitle")}
        >
          {workspace?.id && (
            <AutomationRuleEditor
              projectId={projectId}
              workspaceId={workspace.id}
            />
          )}
        </SettingsSection>
      </SettingsPage>
    </>
  );
}
