import { cn } from "@/lib/cn";

export type BarSegment = {
  key: string;
  hours: number;
  color?: string;
  label: string;
  /** Provisional hours are drawn striped. */
  striped?: boolean;
  className?: string;
};

type UsageBarProps = {
  segments: BarSegment[];
  /** Hours that fill the whole bar. */
  max: number;
  /** A vertical line, e.g. the hours agreed with the account. */
  marker?: { hours: number; label: string };
  className?: string;
};

const pct = (hours: number, max: number) =>
  max > 0 ? Math.min(100, (Math.max(0, hours) / max) * 100) : 0;

/** Stacked horizontal bar made of CSS boxes (no chart library). */
export function UsageBar({ segments, max, marker, className }: UsageBarProps) {
  return (
    <div
      role="img"
      aria-label={segments
        .filter((s) => s.hours > 0)
        .map((s) => `${s.label} ${s.hours}`)
        .join(", ")}
      className={cn(
        "relative flex h-5 w-full overflow-hidden rounded-sm bg-muted",
        className,
      )}
    >
      {segments.map((s) => (
        <span
          key={s.key}
          data-segment={s.key}
          title={`${s.label}: ${s.hours}`}
          className={cn("h-full shrink-0", s.className)}
          style={{
            width: `${pct(s.hours, max)}%`,
            backgroundColor: s.color,
            backgroundImage: s.striped
              ? "repeating-linear-gradient(45deg, transparent 0 4px, rgb(255 255 255 / 0.55) 4px 8px)"
              : undefined,
          }}
        />
      ))}
      {marker ? (
        <span
          data-marker
          title={marker.label}
          className="absolute inset-y-0 w-0.5 bg-foreground"
          style={{ left: `${pct(marker.hours, max)}%` }}
        />
      ) : null}
    </div>
  );
}
