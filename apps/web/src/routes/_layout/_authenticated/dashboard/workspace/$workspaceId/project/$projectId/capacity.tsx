import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import ProjectCapacityView from "@/components/capacity/project-capacity-view";
import ProjectLayout from "@/components/common/project-layout";
import PageTitle from "@/components/page-title";
import useGetProject from "@/hooks/queries/project/use-get-project";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/project/$projectId/capacity",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const { projectId, workspaceId } = Route.useParams();
  const { data: project } = useGetProject({ id: projectId, workspaceId });

  return (
    <ProjectLayout
      projectId={projectId}
      workspaceId={workspaceId}
      activeView="capacity"
    >
      <PageTitle
        title={t("capacity:board.pageTitle", { name: project?.name })}
      />
      <div className="h-full min-h-0 overflow-y-auto bg-background p-4">
        <div className="mx-auto max-w-5xl">
          <ProjectCapacityView
            projectId={projectId}
            workspaceId={workspaceId}
          />
        </div>
      </div>
    </ProjectLayout>
  );
}
