import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AccountDetail } from "@/components/capacity/account-detail";
import WorkspaceLayout from "@/components/common/workspace-layout";
import PageTitle from "@/components/page-title";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/capacity/$accountId",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const { workspaceId, accountId } = Route.useParams();
  const { canManageSettings, isCheckingPermissions, role } =
    useWorkspacePermission();

  return (
    <>
      <PageTitle title={t("capacity:pageTitle")} />
      <WorkspaceLayout title={t("capacity:pageTitle")}>
        <div className="h-full min-h-0 overflow-y-auto p-4">
          {isCheckingPermissions || !role ? (
            <p className="text-muted-foreground text-sm">
              {t("capacity:loading")}
            </p>
          ) : canManageSettings() ? (
            <AccountDetail workspaceId={workspaceId} accountId={accountId} />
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
