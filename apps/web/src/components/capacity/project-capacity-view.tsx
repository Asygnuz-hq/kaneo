import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useProjectCapacity } from "@/hooks/queries/capacity/use-project-capacity";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { LIGHT_BADGE } from "./light";
import { loadLight } from "./load-light";
import { formatHours } from "./matrix-totals";
import { UsageBar } from "./usage-bar";

const LIGHT_COLOR = { green: "#059669", amber: "#d97706", red: "#dc2626" };

export default function ProjectCapacityView({
  projectId,
  workspaceId,
}: {
  projectId: string;
  workspaceId: string;
}) {
  const { t } = useTranslation();
  const { data, isLoading, error } = useProjectCapacity(projectId);
  const { canManageSettings } = useWorkspacePermission();

  if (isLoading) {
    return (
      <p className="text-muted-foreground text-sm">{t("capacity:loading")}</p>
    );
  }
  if (error || !data) {
    return (
      <p className="text-destructive text-sm">
        {t("capacity:board.loadError")}
      </p>
    );
  }

  if (!data.linked) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{t("capacity:board.emptyTitle")}</EmptyTitle>
          <EmptyDescription>
            {canManageSettings()
              ? t("capacity:board.emptyDescription")
              : t("capacity:board.emptyDescriptionNoAccess")}
          </EmptyDescription>
        </EmptyHeader>
        {canManageSettings() ? (
          <EmptyContent>
            <Button
              size="sm"
              render={
                <Link
                  to="/dashboard/workspace/$workspaceId/capacity"
                  params={{ workspaceId }}
                />
              }
            >
              {t("capacity:board.link")}
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  const scale = Math.max(
    1,
    ...data.people.map((p) => Math.max(p.assignedH, p.pendingH)),
  );

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        {t("capacity:board.horizon", {
          weeks: data.horizon.weeks,
          days: formatHours(data.horizon.workingDays),
          start: data.horizon.start,
          end: data.horizon.end,
        })}
      </p>
      {data.people.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t("capacity:board.noPeople")}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("capacity:matrix.person")}</TableHead>
              <TableHead className="w-1/3">
                {t("capacity:board.load")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:board.pending")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:board.assigned")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:board.other")}
              </TableHead>
              <TableHead>{t("capacity:matrix.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.people.map((p) => {
              const light = loadLight(p.pendingH, p.assignedH);
              return (
                <TableRow key={p.userId}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>
                    <UsageBar
                      max={scale}
                      segments={[
                        {
                          key: "pending",
                          hours: p.pendingH,
                          color: LIGHT_COLOR[light],
                          label: t("capacity:board.pending"),
                        },
                      ]}
                      marker={{
                        hours: p.assignedH,
                        label: t("capacity:board.assigned"),
                      }}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatHours(p.pendingH)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatHours(p.assignedH)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatHours(p.otherH)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={LIGHT_BADGE[light]}>
                      {t(`capacity:light.${light}`)}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {data.unassignedPendingH > 0 ? (
        <p className="text-sm">
          {t("capacity:board.unassigned", {
            hours: formatHours(data.unassignedPendingH),
          })}
        </p>
      ) : null}
      {data.tasksWithoutEstimate > 0 ? (
        <p className="text-sm">
          {t("capacity:board.withoutEstimate", {
            count: data.tasksWithoutEstimate,
          })}
        </p>
      ) : null}
      <p className="text-muted-foreground text-xs">
        {t("capacity:board.hint")}
      </p>
    </div>
  );
}
