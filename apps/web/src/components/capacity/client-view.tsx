import { useTranslation } from "react-i18next";
import { ClientGantt } from "./client-gantt";
import { KIND_COLOR, streamColor } from "./light";
import { formatHours } from "./matrix-totals";
import type { ClientView } from "./types";
import { type BarSegment, UsageBar } from "./usage-bar";

// @page cannot be scoped to an element, so it only exists while this view is
// mounted. Everything outside the document is hidden when printing.
const PRINT_CSS = `
@page { size: A4 landscape; margin: 10mm; }
@media print {
  body * { visibility: hidden !important; }
  .capacity-print-root, .capacity-print-root * { visibility: visible !important; }
  .capacity-print-root { position: absolute; left: 0; top: 0; width: 100%; }
  .capacity-print-root section { break-inside: avoid; }
}`;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2 break-inside-avoid">
      <h3 className="font-semibold text-sm">{title}</h3>
      {children}
    </section>
  );
}

const streamKey = (s: { name: string; kind: string; apps: string | null }) =>
  `${s.name}|${s.kind}|${s.apps ?? ""}`;

/** What the client sees. Read-only; only ever fed the allowlisted view. */
export function ClientViewDocument({ view }: { view: ClientView }) {
  const { t } = useTranslation();
  const scale = Math.max(
    1,
    ...view.people.map((p) => Math.max(p.dayH, p.assignedH + p.reserveH)),
  );
  const colorOf = (i: number) => streamColor(view.streams[i]?.color ?? null, i);
  const kinds = ["service", "management", "project"] as const;

  return (
    <article className="capacity-print-root space-y-6 bg-background p-4 text-foreground">
      <style>{PRINT_CSS}</style>
      <header className="space-y-0.5">
        <h2 className="font-semibold text-xl">{view.name}</h2>
        {view.clientLabel ? (
          <p className="text-muted-foreground text-sm">{view.clientLabel}</p>
        ) : null}
        <p className="text-muted-foreground text-xs">
          {t("capacity:client.cycle", {
            start: view.cycle.start,
            end: view.cycle.end,
          })}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["dayH", view.totals.dayH],
            ["reserveH", view.totals.reserveH],
            ["freeH", view.totals.freeH],
            ["overH", view.totals.overH],
          ] as const
        ).map(([key, value]) => (
          <div key={key} className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs">
              {t(`capacity:client.kpi.${key}`)}
            </p>
            <p className="font-semibold text-2xl tabular-nums">
              {formatHours(value)}
            </p>
          </div>
        ))}
      </section>

      <Section title={t("capacity:client.teamDay")}>
        <UsageBar
          max={Math.max(view.totals.dayH, 1)}
          segments={[
            ...kinds.map((k) => ({
              key: k,
              hours: view.byKind[k],
              color: KIND_COLOR[k],
              label: t(`capacity:kind.${k}`),
            })),
            {
              key: "reserve",
              hours: view.totals.reserveH,
              className: "bg-muted-foreground/40",
              label: t("capacity:summary.reserve"),
            },
          ]}
        />
        <ul className="flex flex-wrap gap-x-4 text-muted-foreground text-xs">
          {kinds.map((k) => (
            <li key={k}>
              {t(`capacity:kind.${k}`)} {formatHours(view.byKind[k])}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("capacity:client.people")}>
        {view.people.map((p) => {
          const segments: BarSegment[] = [
            ...p.segments.map((g) => ({
              key: `${g.stream}`,
              hours: g.hours,
              color: colorOf(g.stream),
              label: view.streams[g.stream]?.name ?? "",
              striped: p.allocationProvisional,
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
              key={p.name}
              className="grid items-center gap-3 sm:grid-cols-[14rem_1fr_6rem]"
            >
              <span className="truncate text-sm">
                {p.name}
                {p.roleLabel ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · {p.roleLabel}
                  </span>
                ) : null}
              </span>
              <UsageBar
                segments={segments}
                max={scale}
                marker={{
                  hours: p.dayH,
                  label: t("capacity:summary.agreed", {
                    hours: formatHours(p.dayH),
                  }),
                }}
              />
              <span className="text-sm tabular-nums">
                {formatHours(p.dayH)}
                {p.hoursEstimated ? "*" : ""}
                {p.allocationProvisional
                  ? ` ${t("capacity:client.provisional")}`
                  : ""}
              </span>
            </div>
          );
        })}
        <p className="text-muted-foreground text-xs">
          {t("capacity:client.legend")}
        </p>
      </Section>

      <Section title={t("capacity:client.units")}>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {view.unitGroups.map((g) => (
            <li
              key={`${g.scope}:${g.unit}`}
              className="flex justify-between gap-3 rounded border px-3 py-1.5"
            >
              <span>
                {g.scope === "exclusive"
                  ? g.unit
                  : t(`capacity:summary.unit.${g.scope}`)}
                <span className="ml-2 text-muted-foreground text-xs">
                  {g.streams.map((i) => view.streams[i]?.name).join(", ")}
                </span>
              </span>
              <span className="tabular-nums">{formatHours(g.hoursPerDay)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("capacity:client.streams")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {view.streams.map((s, i) => (
            <div
              key={streamKey(s)}
              className="space-y-1 rounded-lg border p-3 text-sm"
            >
              <p className="flex items-center gap-2 font-medium">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: colorOf(i) }}
                />
                {s.name}
                <span className="font-normal text-muted-foreground text-xs">
                  {t(`capacity:kind.${s.kind}`)}
                </span>
              </p>
              {s.apps ? (
                <p className="text-muted-foreground text-xs">{s.apps}</p>
              ) : null}
              <p className="text-xs tabular-nums">
                {s.startDate ?? "?"} → {s.endDate ?? "?"}
                {s.projectedEnd
                  ? ` · ${t("capacity:client.projected", { date: s.projectedEnd })}`
                  : ""}
                {s.projectedEndNote ? ` (${s.projectedEndNote})` : ""}
              </p>
              <p className="text-xs">
                {formatHours(s.hoursPerDay)} {t("capacity:perDay")}
                {s.progressPct === null
                  ? ""
                  : ` · ${Math.round(s.progressPct)}%`}
                {s.late ? ` · ${t("capacity:client.late")}` : ""}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("capacity:client.gantt")}>
        <ClientGantt view={view} />
      </Section>

      <Section title={t("capacity:client.matrix")}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-3 font-medium" />
                {view.streams.map((s) => (
                  <th key={streamKey(s)} className="px-2 py-1 font-medium">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.people.map((p, pi) => (
                <tr key={p.name} className="border-t">
                  <td className="py-1 pr-3">{p.name}</td>
                  {view.streams.map((s) => {
                    const h = s.team.find((x) => x.person === pi)?.hours;
                    return (
                      <td key={streamKey(s)} className="px-2 py-1 tabular-nums">
                        {h ? formatHours(h) : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {view.pending.length > 0 ? (
        <Section title={t("capacity:client.pending")}>
          <ul className="list-disc pl-5 text-sm">
            {view.pending.map((p) => (
              <li key={`${p.code}:${p.subjects.join("|")}`}>
                {t(`capacity:pending.${p.code}`, {
                  subjects: p.subjects.join(", "),
                  hours: formatHours(p.hours ?? 0),
                })}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </article>
  );
}
