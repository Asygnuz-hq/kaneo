import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDay } from "./format-day";
import { AllocationMatrix } from "./allocation-matrix";
import { STREAM_PALETTE, streamColor } from "./light";
import { StreamDialog, type StreamForm } from "./stream-dialog";
import type { AccountStream, CapacityEditor, LiveAccount } from "./types";

type StreamsTabProps = {
  live: LiveAccount;
  projects: { id: string; name: string }[];
  editor: CapacityEditor;
};

export function StreamsTab({ live, projects, editor }: StreamsTabProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<AccountStream | "new" | null>(null);
  const [removing, setRemoving] = useState<AccountStream | null>(null);

  const submit = (form: StreamForm) =>
    editing && editing !== "new"
      ? editor.saveStream(editing.id, form)
      : editor.createStream({ ...form, position: live.streams.length });

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-sm">{t("capacity:streams.title")}</h3>
          <Button size="xs" onClick={() => setEditing("new")}>
            {t("capacity:streams.add")}
          </Button>
        </div>
        {live.streams.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t("capacity:streams.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("capacity:streams.name")}</TableHead>
                <TableHead>{t("capacity:streams.kind")}</TableHead>
                <TableHead>{t("capacity:streams.project")}</TableHead>
                <TableHead>{t("capacity:streams.units")}</TableHead>
                <TableHead>{t("capacity:streams.dates")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {live.streams.map((s, i) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: streamColor(s.color, i) }}
                      />
                      {s.name}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {t(`capacity:kind.${s.kind}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{s.projectName ?? "-"}</TableCell>
                  <TableCell>{s.businessUnits.join(", ") || "-"}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatDay(s.startDate, t("capacity:tbd"))} →{" "}
                    {formatDay(s.endDate, t("capacity:tbd"))}
                    {s.projectedEnd
                      ? ` (${formatDay(s.projectedEnd, t("capacity:tbd"))})`
                      : ""}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t("capacity:streams.editNamed", {
                        name: s.name,
                      })}
                      onClick={() => setEditing(s)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t("capacity:streams.removeNamed", {
                        name: s.name,
                      })}
                      onClick={() => setRemoving(s)}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="font-medium text-sm">{t("capacity:matrix.title")}</h3>
          <p className="text-muted-foreground text-xs">
            {t("capacity:matrix.hint")}
          </p>
        </div>
        {live.members.length === 0 || live.streams.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t(
              live.members.length === 0 && live.streams.length === 0
                ? "capacity:matrix.emptyBoth"
                : live.members.length === 0
                  ? "capacity:matrix.emptyPeople"
                  : "capacity:matrix.emptyStreams",
            )}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <AllocationMatrix
              members={live.members}
              streams={live.streams}
              allocations={live.allocations}
              people={live.calculated.people}
              disabled={editor.isSaving}
              onChange={editor.setCell}
            />
          </div>
        )}
      </section>

      <StreamDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        stream={editing && editing !== "new" ? editing : undefined}
        projects={projects}
        defaultColor={
          editing && editing !== "new"
            ? streamColor(
                editing.color,
                live.streams.findIndex((s) => s.id === editing.id),
              )
            : STREAM_PALETTE[live.streams.length % STREAM_PALETTE.length]
        }
        onSubmit={submit}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("capacity:streams.removeTitle", { name: removing?.name })}
        description={t("capacity:streams.removeDescription")}
        confirmLabel={t("capacity:streams.remove")}
        onConfirm={async () => {
          if (removing) await editor.removeStream(removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
}
