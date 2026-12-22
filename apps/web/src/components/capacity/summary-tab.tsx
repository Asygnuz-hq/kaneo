import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KIND_COLOR, LIGHT_BADGE, streamColor } from "./light";
import { formatHours } from "./matrix-totals";
import { barScale, unitHours } from "./summary-model";
import type { LiveAccount } from "./types";
import { type BarSegment, UsageBar } from "./usage-bar";

function Kpi({
  label,
  value,
  suffix,
}: {
  label: string;
  value: string;
  suffix?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">
          {value}
          {suffix ? (
            <span className="ml-1 font-normal text-muted-foreground text-sm">
              {suffix}
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
    </Card>
  );
}

export function SummaryTab({ live }: { live: LiveAccount }) {
  const { t } = useTranslation();
  const { calculated } = live;
  const { totals } = calculated;
  const nameOf = new Map(live.members.map((m) => [m.userId, m.name]));
  const streamIndex = new Map(live.streams.map((s, i) => [s.id, i]));
  const streamOf = new Map(live.streams.map((s) => [s.id, s]));
  const resultOf = new Map(calculated.streams.map((r) => [r.id, r]));
  const blocked = new Map(live.blockedTasks.map((b) => [b.streamId, b.count]));
  const actual = new Map(live.actualHours.map((a) => [a.userId, a.hours]));
  const scale = barScale(calculated.people);
  const units = unitHours(live.streams, calculated.streams);
  const unitLabel = (u: (typeof units)[number]) =>
    u.scope === "exclusive"
      ? (u.unit ?? "")
      : t(`capacity:summary.unit.${u.scope}`);

  const daySegments: BarSegment[] = [
    ...(["service", "management", "project"] as const).map((k) => ({
      key: k,
      hours: totals.byKind[k],
      color: KIND_COLOR[k],
      label: t(`capacity:kind.${k}`),
    })),
    {
      key: "reserve",
      hours: totals.reserveH,
      className: "bg-muted-foreground/40",
      label: t("capacity:summary.reserve"),
    },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi
          label={t("capacity:summary.capacity")}
          value={formatHours(totals.capacityH)}
          suffix={t("capacity:perDay")}
        />
        <Kpi
          label={t("capacity:summary.reserve")}
          value={formatHours(totals.reserveH)}
          suffix={t("capacity:perDay")}
        />
        <Kpi
          label={t("capacity:summary.free")}
          value={formatHours(totals.freeH)}
          suffix={t("capacity:perDay")}
        />
        <Kpi
          label={t("capacity:summary.overload")}
          value={formatHours(totals.overloadH)}
          suffix={t("capacity:perDay")}
        />
        <Card>
          <CardHeader>
            <CardDescription>
              {t("capacity:summary.utilization")}
            </CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl tabular-nums">
              {totals.util === null || !Number.isFinite(totals.util)
                ? "-"
                : `${Math.round(totals.util * 100)}%`}
              <Badge variant={LIGHT_BADGE[totals.light]}>
                {t(`capacity:light.${totals.light}`)}
              </Badge>
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <section className="space-y-2">
        <h3 className="font-medium text-sm">{t("capacity:summary.teamDay")}</h3>
        <UsageBar segments={daySegments} max={Math.max(totals.capacityH, 1)} />
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
          {daySegments.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span
                className={`size-2 rounded-full ${s.className ?? ""}`}
                style={{ backgroundColor: s.color }}
              />
              {s.label} {formatHours(s.hours)}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="font-medium text-sm">
            {t("capacity:summary.people")}
          </h3>
          <p className="text-muted-foreground text-xs">
            {t("capacity:summary.peopleHint")}
          </p>
        </div>
        {calculated.people.map((p) => {
          const segments: BarSegment[] = [
            ...p.segments.map((g) => ({
              key: g.streamId,
              hours: g.hours,
              color: streamColor(
                streamOf.get(g.streamId)?.color ?? null,
                streamIndex.get(g.streamId) ?? 0,
              ),
              label: streamOf.get(g.streamId)?.name ?? "",
            })),
            {
              key: "reserve",
              hours: p.reserveH,
              className: "bg-muted-foreground/40",
              label: t("capacity:summary.reserve"),
            },
          ];
          return (
            <div
              key={p.userId}
              className="grid items-center gap-3 sm:grid-cols-[10rem_1fr_auto]"
            >
              <span className="truncate text-sm">{nameOf.get(p.userId)}</span>
              <UsageBar
                segments={segments}
                max={scale}
                marker={{
                  hours: p.jornada,
                  label: t("capacity:summary.agreed", {
                    hours: formatHours(p.jornada),
                  }),
                }}
              />
              <Badge variant={LIGHT_BADGE[p.light]}>
                {formatHours(p.assignedH)}/{formatHours(p.jornada)}{" "}
                {t("capacity:perDay")}
              </Badge>
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h3 className="font-medium text-sm">{t("capacity:summary.units")}</h3>
        {units.map((u) => (
          <div
            key={`${u.scope}:${u.unit}`}
            className="grid items-center gap-3 sm:grid-cols-[10rem_1fr_auto]"
          >
            <span className="truncate text-sm">{unitLabel(u)}</span>
            <UsageBar
              segments={[
                {
                  key: "h",
                  hours: u.hours,
                  color: "#2563eb",
                  label: unitLabel(u),
                },
              ]}
              max={Math.max(totals.capacityH, 1)}
            />
            <span className="text-sm tabular-nums">{formatHours(u.hours)}</span>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <div>
          <h3 className="font-medium text-sm">
            {t("capacity:summary.streams")}
          </h3>
          <p className="text-muted-foreground text-xs">
            {t("capacity:summary.streamsHint")}
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("capacity:streams.name")}</TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.hoursPerDay")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.pending")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.extra")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.progress")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.blocked")}
              </TableHead>
              <TableHead>{t("capacity:matrix.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {live.streams.map((s) => {
              const r = resultOf.get(s.id);
              if (!r) return null;
              return (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">
                    {s.name}
                    {s.projectName ? (
                      <span className="ml-2 text-muted-foreground text-xs">
                        {s.projectName}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatHours(r.hoursPerDay)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatHours(r.pendingH)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatHours(r.extraH)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.progressPct === null
                      ? "-"
                      : `${Math.round(r.progressPct)}%`}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {blocked.get(s.id) ?? 0}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1">
                      <Badge variant={LIGHT_BADGE[r.light]}>
                        {t(`capacity:light.${r.light}`)}
                      </Badge>
                      {r.cycle.late ? (
                        <Badge variant="error">
                          {t("capacity:summary.late", {
                            days: r.cycle.lateDays,
                          })}
                        </Badge>
                      ) : null}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <div>
          <h3 className="font-medium text-sm">
            {t("capacity:summary.actual")}
          </h3>
          <p className="text-muted-foreground text-xs">
            {t("capacity:summary.actualHint")}
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("capacity:matrix.person")}</TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.agreedCycle")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.occupiedCycle")}
              </TableHead>
              <TableHead className="text-right">
                {t("capacity:summary.logged")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {calculated.people.map((p) => (
              <TableRow key={p.userId}>
                <TableCell>{nameOf.get(p.userId)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatHours(p.netCycleH)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatHours(p.occupiedCycleH)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {actual.has(p.userId)
                    ? formatHours(actual.get(p.userId) ?? 0)
                    : "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {calculated.pending.some((p) => p.audience === "internal") ? (
        <section className="space-y-1">
          <h3 className="font-medium text-sm">
            {t("capacity:summary.attention")}
          </h3>
          <ul className="list-disc pl-5 text-sm">
            {calculated.pending
              .filter((p) => p.audience === "internal")
              .map((p) => (
                <li key={`${p.code}:${p.subjects.join("|")}`}>
                  {t(`capacity:pending.${p.code}`, {
                    subjects: p.subjects.join(", "),
                    hours: formatHours(p.hours ?? 0),
                  })}
                </li>
              ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
