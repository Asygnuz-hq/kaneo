import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AccountsList } from "@/components/capacity/accounts-list";
import WorkspaceLayout from "@/components/common/workspace-layout";
import PageTitle from "@/components/page-title";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/capacity/",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const { workspaceId } = Route.useParams();
  const { canManageSettings, isCheckingPermissions } = useWorkspacePermission();

  return (
    <>
      <PageTitle title={t("capacity:pageTitle")} />
      <WorkspaceLayout title={t("capacity:pageTitle")}>
        <div className="h-full min-h-0 overflow-y-auto p-4">
          {isCheckingPermissions ? null : canManageSettings() ? (
            <AccountsList workspaceId={workspaceId} />
          ) : (
            <p className="text-muted-foreground text-sm">
              {t("capacity:forbidden")}
            </p>
          )}
        </div>
      </WorkspaceLayout>
    </>
  );
}
