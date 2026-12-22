import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LabeledField } from "./labeled-field";
import type { AccountStream, StreamKind } from "./types";

const KINDS: StreamKind[] = ["service", "management", "project"];
const NO_PROJECT = "__none";

export type StreamForm = {
  name: string;
  kind: StreamKind;
  projectId: string | null;
  businessUnits: string[];
  apps: string | null;
  startDate: string | null;
  endDate: string | null;
  projectedEnd: string | null;
  projectedEndNote: string | null;
  color: string | null;
};

type StreamDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stream?: AccountStream;
  projects: { id: string; name: string }[];
  /** Accent proposed when the stream has none yet. */
  defaultColor: string;
  onSubmit: (form: StreamForm) => Promise<boolean>;
};

const empty = (v: string) => (v.trim() === "" ? null : v.trim());

function StreamFields({
  stream,
  projects,
  defaultColor,
  onSubmit,
  onClose,
}: Omit<StreamDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(stream?.name ?? "");
  const [kind, setKind] = useState<StreamKind>(stream?.kind ?? "project");
  const [projectId, setProjectId] = useState(stream?.projectId ?? NO_PROJECT);
  const [units, setUnits] = useState(stream?.businessUnits.join(", ") ?? "");
  const [apps, setApps] = useState(stream?.apps ?? "");
  const [startDate, setStartDate] = useState(stream?.startDate ?? "");
  const [endDate, setEndDate] = useState(stream?.endDate ?? "");
  const [projectedEnd, setProjectedEnd] = useState(stream?.projectedEnd ?? "");
  const [note, setNote] = useState(stream?.projectedEndNote ?? "");
  const [color, setColor] = useState(stream?.color ?? defaultColor);

  return (
    <form
      className="contents"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await onSubmit({
          name: name.trim(),
          kind,
          projectId: projectId === NO_PROJECT ? null : projectId,
          businessUnits: units
            .split(",")
            .map((u) => u.trim())
            .filter(Boolean),
          apps: empty(apps),
          startDate: empty(startDate),
          endDate: empty(endDate),
          projectedEnd: empty(projectedEnd),
          projectedEndNote: empty(note),
          color,
        });
        if (ok) onClose();
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {stream ? t("capacity:streams.edit") : t("capacity:streams.add")}
        </DialogTitle>
      </DialogHeader>
      <DialogPanel className="grid gap-4 sm:grid-cols-2">
        <LabeledField id="st-name" label={t("capacity:streams.name")}>
          <Input
            id="st-name"
            value={name}
            required
            onChange={(e) => setName(e.target.value)}
          />
        </LabeledField>
        <LabeledField id="st-kind" label={t("capacity:streams.kind")}>
          <Select
            value={kind}
            onValueChange={(v) => v && setKind(v as StreamKind)}
          >
            <SelectTrigger id="st-kind" size="sm">
              <SelectValue>{t(`capacity:kind.${kind}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`capacity:kind.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </LabeledField>
        <LabeledField
          id="st-project"
          label={t("capacity:streams.project")}
          hint={t("capacity:streams.projectHint")}
        >
          <Select value={projectId} onValueChange={(v) => v && setProjectId(v)}>
            <SelectTrigger id="st-project" size="sm">
              <SelectValue>
                {projectId === NO_PROJECT
                  ? t("capacity:streams.noProject")
                  : projects.find((p) => p.id === projectId)?.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PROJECT}>
                {t("capacity:streams.noProject")}
              </SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </LabeledField>
        <LabeledField id="st-apps" label={t("capacity:streams.apps")}>
          <Input
            id="st-apps"
            value={apps}
            onChange={(e) => setApps(e.target.value)}
          />
        </LabeledField>
        <LabeledField
          id="st-units"
          label={t("capacity:streams.units")}
          hint={t("capacity:streams.unitsHint")}
        >
          <Input
            id="st-units"
            value={units}
            onChange={(e) => setUnits(e.target.value)}
          />
        </LabeledField>
        <LabeledField id="st-color" label={t("capacity:streams.color")}>
          <input
            id="st-color"
            type="color"
            className="block h-8 w-16 cursor-pointer rounded-md border border-input bg-background p-1"
            value={color || defaultColor}
            onChange={(e) => setColor(e.target.value)}
          />
        </LabeledField>
        <LabeledField id="st-start" label={t("capacity:streams.start")}>
          <Input
            id="st-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </LabeledField>
        <LabeledField id="st-end" label={t("capacity:streams.end")}>
          <Input
            id="st-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </LabeledField>
        <LabeledField id="st-proj" label={t("capacity:streams.projectedEnd")}>
          <Input
            id="st-proj"
            type="date"
            value={projectedEnd}
            onChange={(e) => setProjectedEnd(e.target.value)}
          />
        </LabeledField>
        <LabeledField
          id="st-note"
          label={t("capacity:streams.projectedEndNote")}
        >
          <Input
            id="st-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </LabeledField>
      </DialogPanel>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={name.trim() === ""}>
          {t("capacity:save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function StreamDialog({
  open,
  onOpenChange,
  ...rest
}: StreamDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        {open ? (
          <StreamFields {...rest} onClose={() => onOpenChange(false)} />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
