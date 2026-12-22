import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LabeledField } from "./labeled-field";
import { NumberInput } from "./number-input";
import type { CapacityEditor, LiveAccount } from "./types";

type Draft = LiveAccount["account"];

/** Account parameters. The draft restarts when the saved version changes. */
export function ParamsTab({
  account,
  editor,
}: {
  account: Draft;
  editor: CapacityEditor;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(account);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const badCycle =
    !!draft.cycleStart && !!draft.cycleEnd && draft.cycleEnd < draft.cycleStart;
  const empty = (v: string) => (v.trim() === "" ? null : v);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        editor.saveAccount({
          name: draft.name.trim(),
          clientLabel: draft.clientLabel,
          cycleStart: draft.cycleStart,
          cycleEnd: draft.cycleEnd,
          hoursPerDay: draft.hoursPerDay,
          reservePct: draft.reservePct,
          eveFactor: draft.eveFactor,
          visibleToClient: draft.visibleToClient,
          clientPending: draft.clientPending,
          internalNotes: draft.internalNotes,
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <LabeledField id="cap-name" label={t("capacity:params.name")}>
          <Input
            id="cap-name"
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
            required
          />
        </LabeledField>
        <LabeledField id="cap-client" label={t("capacity:params.client")}>
          <Input
            id="cap-client"
            value={draft.clientLabel ?? ""}
            onChange={(e) => set("clientLabel", empty(e.target.value))}
          />
        </LabeledField>
        <LabeledField
          id="cap-hours"
          label={t("capacity:params.hoursPerDay")}
          hint={t("capacity:params.hoursPerDayHint")}
        >
          <NumberInput
            id="cap-hours"
            label={t("capacity:params.hoursPerDay")}
            value={draft.hoursPerDay}
            min={0.25}
            max={24}
            onChange={(v) => v !== null && set("hoursPerDay", v)}
          />
        </LabeledField>
        <LabeledField id="cap-start" label={t("capacity:params.cycleStart")}>
          <Input
            id="cap-start"
            type="date"
            value={draft.cycleStart ?? ""}
            onChange={(e) => set("cycleStart", empty(e.target.value))}
          />
        </LabeledField>
        <LabeledField id="cap-end" label={t("capacity:params.cycleEnd")}>
          <Input
            id="cap-end"
            type="date"
            value={draft.cycleEnd ?? ""}
            aria-invalid={badCycle || undefined}
            onChange={(e) => set("cycleEnd", empty(e.target.value))}
          />
          {badCycle ? (
            <p className="text-destructive text-xs">
              {t("capacity:params.badCycle")}
            </p>
          ) : null}
        </LabeledField>
        <LabeledField
          id="cap-reserve"
          label={t("capacity:params.reservePct")}
          hint={t("capacity:params.reservePctHint")}
        >
          <NumberInput
            id="cap-reserve"
            label={t("capacity:params.reservePct")}
            value={draft.reservePct}
            max={100}
            step={5}
            onChange={(v) => v !== null && set("reservePct", v)}
          />
        </LabeledField>
        <LabeledField
          id="cap-eve"
          label={t("capacity:params.eveFactor")}
          hint={t("capacity:params.eveFactorHint")}
        >
          <NumberInput
            id="cap-eve"
            label={t("capacity:params.eveFactor")}
            value={draft.eveFactor}
            max={1}
            step={0.1}
            onChange={(v) => v !== null && set("eveFactor", v)}
          />
        </LabeledField>
        <div className="flex items-center gap-3 self-end pb-1.5">
          <Switch
            id="cap-visible"
            checked={draft.visibleToClient}
            onCheckedChange={(v) => set("visibleToClient", v)}
          />
          <label htmlFor="cap-visible" className="text-sm">
            {t("capacity:params.visibleToClient")}
          </label>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <LabeledField
          id="cap-pending"
          label={t("capacity:params.clientPending")}
          hint={t("capacity:params.clientPendingHint")}
        >
          <Textarea
            id="cap-pending"
            rows={4}
            value={draft.clientPending ?? ""}
            onChange={(e) => set("clientPending", empty(e.target.value))}
          />
        </LabeledField>
        <LabeledField
          id="cap-notes"
          label={t("capacity:params.internalNotes")}
          hint={t("capacity:params.internalNotesHint")}
        >
          <Textarea
            id="cap-notes"
            rows={4}
            value={draft.internalNotes ?? ""}
            onChange={(e) => set("internalNotes", empty(e.target.value))}
          />
        </LabeledField>
      </div>
      <Button
        type="submit"
        size="sm"
        disabled={editor.isSaving || badCycle || draft.name.trim() === ""}
      >
        {t("capacity:save")}
      </Button>
    </form>
  );
}
