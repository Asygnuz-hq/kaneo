import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useCreateAbsence,
  useDeleteAbsence,
} from "@/hooks/mutations/capacity/use-absence-mutations";
import { useAbsences } from "@/hooks/queries/capacity/use-absences";
import { toast } from "@/lib/toast";
import { formatDay } from "./format-day";
import { LabeledField } from "./labeled-field";
import type { LiveAccount } from "./types";

const TEAM = "__team";
type AbsenceKind = "absence" | "holiday" | "eve";

export function CalendarTab({
  workspaceId,
  live,
}: {
  workspaceId: string;
  live: LiveAccount;
}) {
  const { t } = useTranslation();
  const { start, end } = live.calculated.cycle;
  const { data: absences = [] } = useAbsences(workspaceId, start, end);
  const create = useCreateAbsence(workspaceId);
  const remove = useDeleteAbsence(workspaceId);
  const [who, setWho] = useState(TEAM);
  const [kind, setKind] = useState<AbsenceKind>("absence");
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(start);
  const [name, setName] = useState("");
  const tbd = t("capacity:tbd");
  const personName = (id: string | null) =>
    id === null
      ? t("capacity:calendar.team")
      : (live.members.find((m) => m.userId === id)?.name ??
        t("capacity:calendar.other"));

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h3 className="font-medium text-sm">
          {t("capacity:calendar.computed")}
        </h3>
        <p className="text-muted-foreground text-xs">
          {t("capacity:calendar.computedHint", {
            days: live.calculated.cycle.factorDays,
          })}
        </p>
        {live.calendarDays.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t("capacity:calendar.noneInCycle")}
          </p>
        ) : (
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {live.calendarDays.map((d) => (
              <li key={d.date} className="flex items-center gap-2">
                <span className="tabular-nums">{formatDay(d.date, tbd)}</span>
                <span>{d.code ? t(`capacity:holiday.${d.code}`) : d.name}</span>
                <Badge variant={d.factor === 0 ? "secondary" : "warning"}>
                  {d.factor === 0
                    ? t("capacity:calendar.holiday")
                    : t("capacity:calendar.eve", { factor: d.factor })}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-medium text-sm">
          {t("capacity:calendar.entries")}
        </h3>
        <form
          className="grid items-end gap-3 sm:grid-cols-6"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await create.mutateAsync({
                userId: who === TEAM ? null : who,
                kind,
                startDate: from,
                endDate: to < from ? from : to,
                name: name.trim() || null,
              });
              setWho(TEAM);
              setKind("absence");
              setFrom(start);
              setTo(start);
              setName("");
            } catch (error) {
              toast.error(
                error instanceof Error ? error.message : String(error),
              );
            }
          }}
        >
          <LabeledField id="ab-who" label={t("capacity:calendar.who")}>
            <Select value={who} onValueChange={(v) => v && setWho(v)}>
              <SelectTrigger id="ab-who" size="sm">
                <SelectValue>
                  {personName(who === TEAM ? null : who)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TEAM}>
                  {t("capacity:calendar.team")}
                </SelectItem>
                {live.members.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </LabeledField>
          <LabeledField id="ab-kind" label={t("capacity:calendar.kind")}>
            <Select
              value={kind}
              onValueChange={(v) => v && setKind(v as AbsenceKind)}
            >
              <SelectTrigger id="ab-kind" size="sm">
                <SelectValue>
                  {t(`capacity:calendar.kinds.${kind}`)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(["absence", "holiday", "eve"] as const).map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(`capacity:calendar.kinds.${k}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </LabeledField>
          <LabeledField id="ab-from" label={t("capacity:calendar.from")}>
            <Input
              id="ab-from"
              type="date"
              value={from}
              required
              onChange={(e) => setFrom(e.target.value)}
            />
          </LabeledField>
          <LabeledField id="ab-to" label={t("capacity:calendar.to")}>
            <Input
              id="ab-to"
              type="date"
              value={to}
              required
              onChange={(e) => setTo(e.target.value)}
            />
          </LabeledField>
          <LabeledField id="ab-name" label={t("capacity:calendar.name")}>
            <Input
              id="ab-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </LabeledField>
          <Button type="submit" size="sm" disabled={create.isPending}>
            {t("capacity:calendar.add")}
          </Button>
        </form>
        {absences.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t("capacity:calendar.empty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("capacity:calendar.who")}</TableHead>
                <TableHead>{t("capacity:calendar.kind")}</TableHead>
                <TableHead>{t("capacity:calendar.from")}</TableHead>
                <TableHead>{t("capacity:calendar.to")}</TableHead>
                <TableHead>{t("capacity:calendar.name")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {absences.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{personName(a.userId)}</TableCell>
                  <TableCell>
                    {t(`capacity:calendar.kinds.${a.kind}`)}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatDay(a.startDate, tbd)}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatDay(a.endDate, tbd)}
                  </TableCell>
                  <TableCell>{a.name ?? ""}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t("capacity:calendar.remove")}
                      onClick={() => remove.mutate(a.id)}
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
    </div>
  );
}
