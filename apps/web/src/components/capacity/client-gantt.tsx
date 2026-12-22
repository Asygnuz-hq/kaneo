import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  subDays,
} from "date-fns";
import { parseTaskDate } from "../gantt/timeline";
import { formatDate } from "@/lib/format";
import { formatDay } from "./format-day";
import { KIND_COLOR } from "./light";
import type { ClientView } from "./types";

// Read-only, stream-level Gantt for the client. It deliberately shares only
// the date window maths with the internal Gantt, not its task bars or route.

/** Days of breathing room around the first and last date. */
const MARGIN = 3;

const dayOf = (iso: string | null) => parseTaskDate(iso);

export function ClientGantt({
  view,
  today = new Date(),
}: {
  view: ClientView;
  today?: Date;
}) {
  const cycleStart = dayOf(view.cycle.start);
  const cycleEnd = dayOf(view.cycle.end);
  if (!cycleStart || !cycleEnd) return null;

  const milestones = view.milestones ?? [];
  const rows = view.streams.map((s, i) => {
    const continuous = s.kind === "service";
    // A non-service stream with no dates has nothing to draw: keep its row only.
    const undated = !continuous && !s.startDate && !s.endDate;
    const start = (continuous ? null : dayOf(s.startDate)) ?? cycleStart;
    const end = (continuous ? null : dayOf(s.endDate)) ?? cycleEnd;
    const projected = dayOf(s.projectedEnd);
    return {
      stream: s,
      index: i,
      continuous,
      undated,
      start,
      end,
      projected: projected && projected > end ? projected : null,
      milestones: milestones
        .filter((m) => m.stream === i)
        .flatMap((m) => {
          const date = dayOf(m.date);
          return date ? [{ title: m.title, date }] : [];
        }),
    };
  });

  // Fit the range to the data (continuous streams already span the cycle), so
  // there are no empty months around it.
  const dates = rows.flatMap((r) => [
    r.start,
    r.projected ?? r.end,
    ...r.milestones.map((m) => m.date),
  ]);
  if (dates.length === 0) return null;
  const rangeStart = subDays(new Date(Math.min(...dates.map(Number))), MARGIN);
  const rangeEnd = addDays(new Date(Math.max(...dates.map(Number))), MARGIN);
  const timeline = {
    rangeStart,
    rangeEnd,
    days: eachDayOfInterval({ start: rangeStart, end: rangeEnd }),
  };

  const total = timeline.days.length;
  const offset = (d: Date) =>
    Math.min(
      100,
      Math.max(
        0,
        (differenceInCalendarDays(d, timeline.rangeStart) / total) * 100,
      ),
    );
  // A bar covers its last day, so it ends at the start of the next one.
  const span = (a: Date, b: Date) => ({
    left: `${offset(a)}%`,
    width: `${Math.max(0.5, offset(b) + 100 / total - offset(a))}%`,
  });
  const months = timeline.days.filter((d, i) => i === 0 || d.getDate() === 1);
  const todayOffset =
    today >= timeline.rangeStart && today <= timeline.rangeEnd
      ? offset(today)
      : null;

  return (
    <div
      className="space-y-1 overflow-x-auto text-xs"
      data-testid="client-gantt"
    >
      <div className="min-w-[40rem] space-y-1">
        <div className="relative ml-40 h-4 text-muted-foreground">
          {months.map((d) => (
            <span
              key={d.toISOString()}
              className="absolute"
              style={{ left: `${offset(d)}%` }}
            >
              {formatDate(d, { month: "short", year: "numeric" })}
            </span>
          ))}
        </div>
        {rows.map((r) => {
          const color = KIND_COLOR[r.stream.kind];
          return (
            <div
              key={`${r.stream.name}|${r.index}`}
              className="flex items-center gap-2"
              data-stream-row={r.index}
            >
              <span className="w-38 shrink-0 truncate" title={r.stream.name}>
                {r.stream.name}
              </span>
              <div className="relative h-6 flex-1 rounded bg-muted/40">
                {r.undated ? null : (
                  <div
                    data-bar={r.continuous ? "cycle" : "stream"}
                    className="absolute inset-y-1.5 rounded"
                    style={{
                      ...span(r.start, r.end),
                      backgroundColor: color,
                      opacity: r.continuous ? 0.35 : 1,
                    }}
                  />
                )}
                {r.projected ? (
                  <div
                    data-bar="projected"
                    className="absolute inset-y-1.5 rounded border border-dashed"
                    style={{
                      ...span(
                        new Date(r.end.getTime() + 86_400_000),
                        r.projected,
                      ),
                      borderColor: color,
                    }}
                  />
                ) : null}
                {r.milestones.map((m) => (
                  <div
                    key={`${m.title}|${m.date.toISOString()}`}
                    data-milestone={m.title}
                    role="img"
                    aria-label={`${m.title} ${formatDay(format(m.date, "yyyy-MM-dd"), "")}`}
                    title={`${m.title} · ${formatDay(format(m.date, "yyyy-MM-dd"), "")}`}
                    className="absolute top-1 size-4 -translate-x-1/2 rotate-45 border bg-foreground"
                    style={{ left: `${offset(m.date) + 50 / total}%` }}
                  />
                ))}
                {todayOffset !== null ? (
                  <div
                    data-today
                    className="absolute inset-y-0 w-px bg-red-500"
                    style={{ left: `${todayOffset}%` }}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {milestones.length > 0 ? (
        <ul className="ml-40 flex flex-wrap gap-x-4 pt-1 text-muted-foreground">
          {milestones.map((m) => (
            <li key={`${m.stream}|${m.title}|${m.date}`}>
              {"◆ "}
              {m.title} · {formatDay(m.date, "")}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
