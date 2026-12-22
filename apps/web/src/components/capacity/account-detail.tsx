import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useCapacityEditor } from "@/hooks/mutations/capacity/use-capacity-editor";
import useGetProjects from "@/hooks/queries/project/use-get-projects";
import { useLiveAccount } from "@/hooks/queries/capacity/use-capacity-queries";
import useGetFullWorkspace from "@/hooks/queries/workspace/use-get-full-workspace";
import { CalendarTab } from "./calendar-tab";
import { ClientViewTab } from "./client-view-tab";
import { ParamsTab } from "./params-tab";
import { StreamsTab } from "./streams-tab";
import { SummaryTab } from "./summary-tab";
import { TeamTab } from "./team-tab";

const TABS = [
  "params",
  "team",
  "streams",
  "calendar",
  "summary",
  "client",
] as const;

export function AccountDetail({
  workspaceId,
  accountId,
}: {
  workspaceId: string;
  accountId: string;
}) {
  const { t } = useTranslation();
  const {
    data: live,
    isLoading,
    error,
  } = useLiveAccount(workspaceId, accountId);
  const queryClient = useQueryClient();
  const editor = useCapacityEditor(workspaceId, accountId);
  const { data: projects } = useGetProjects({ workspaceId });
  const { data: workspace } = useGetFullWorkspace({ workspaceId });

  if (isLoading) {
    return (
      <p className="text-muted-foreground text-sm">{t("capacity:loading")}</p>
    );
  }
  if (error || !live) {
    return (
      <p className="text-destructive text-sm">{t("capacity:loadError")}</p>
    );
  }

  const workspacePeople = (workspace?.members ?? []).map((m) => ({
    userId: m.userId,
    name: m.user.name,
  }));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Button
          variant="ghost"
          size="xs"
          render={
            <Link
              to="/dashboard/workspace/$workspaceId/capacity"
              params={{ workspaceId }}
            />
          }
        >
          <ArrowLeft /> {t("capacity:account.back")}
        </Button>
        <h1 className="font-semibold text-xl">{live.account.name}</h1>
      </div>
      {editor.conflict ? (
        <Alert variant="warning" role="alert">
          <AlertTitle>{t("capacity:conflict.title")}</AlertTitle>
          <AlertDescription>
            {t("capacity:conflict.description")}
          </AlertDescription>
          <AlertAction>
            <Button
              size="xs"
              variant="outline"
              onClick={editor.dismissConflict}
            >
              {t("capacity:conflict.dismiss")}
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      <Tabs
        defaultValue="params"
        // Results are live; reopen a tab on fresh numbers.
        onValueChange={() =>
          queryClient.invalidateQueries({ queryKey: ["capacity"] })
        }
      >
        <TabsList>
          {TABS.map((tab) => (
            <TabsTab key={tab} value={tab}>
              {t(`capacity:tabs.${tab}`)}
            </TabsTab>
          ))}
        </TabsList>
        <TabsPanel value="params" className="pt-4">
          <ParamsTab
            key={live.account.version}
            account={live.account}
            editor={editor}
          />
        </TabsPanel>
        <TabsPanel value="team" className="pt-4">
          <TeamTab
            members={live.members}
            workspacePeople={workspacePeople}
            hoursPerDay={live.account.hoursPerDay}
            editor={editor}
          />
        </TabsPanel>
        <TabsPanel value="streams" className="pt-4">
          <StreamsTab
            live={live}
            projects={(projects ?? []).map((p) => ({ id: p.id, name: p.name }))}
            editor={editor}
          />
        </TabsPanel>
        <TabsPanel value="calendar" className="pt-4">
          <CalendarTab workspaceId={workspaceId} live={live} />
        </TabsPanel>
        <TabsPanel value="summary" className="pt-4">
          <SummaryTab live={live} />
        </TabsPanel>
        <TabsPanel value="client" className="pt-4">
          <ClientViewTab
            workspaceId={workspaceId}
            accountId={accountId}
            visibleToClient={live.account.visibleToClient}
          />
        </TabsPanel>
      </Tabs>
    </div>
  );
}
