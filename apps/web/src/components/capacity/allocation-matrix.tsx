import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from "@/components/ui/number-field";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hoursInputProps } from "@/lib/hours-input";
import { streamColor } from "./light";
import {
  cellValue,
  columnTotal,
  formatHours,
  grandTotal,
  rowTotal,
} from "./matrix-totals";
import type {
  AccountMember,
  AccountStream,
  Allocation,
  PersonResult,
} from "./types";

// With many streams the grid scrolls sideways inside its container; the person
// column and the totals/status columns stay pinned so nothing is cut off.
const STICKY = "sticky z-10 bg-background";
const LEFT = `${STICKY} left-0`;
const RIGHT = {
  assigned: `${STICKY} right-88 w-20 min-w-20`,
  reserve: `${STICKY} right-68 w-20 min-w-20`,
  free: `${STICKY} right-48 w-20 min-w-20`,
  status: `${STICKY} right-0 w-48 min-w-48`,
};

type AllocationMatrixProps = {
  members: AccountMember[];
  streams: AccountStream[];
  allocations: Allocation[];
  people: PersonResult[];
  disabled?: boolean;
  onChange: (streamId: string, userId: string, hoursPerDay: number) => void;
};

/** Person x stream grid of hours per day, with totals, reserve and free hours. */
export function AllocationMatrix({
  members,
  streams,
  allocations,
  people,
  disabled,
  onChange,
}: AllocationMatrixProps) {
  const { t, i18n } = useTranslation();
  const result = new Map(people.map((p) => [p.userId, p]));

  return (
    <Table aria-label={t("capacity:matrix.title")}>
      <TableHeader>
        <TableRow>
          <TableHead className={LEFT}>{t("capacity:matrix.person")}</TableHead>
          {streams.map((s) => (
            <TableHead key={s.id} className="min-w-24">
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: streamColor(s.kind) }}
                />
                <span className="truncate">{s.name}</span>
              </span>
            </TableHead>
          ))}
          <TableHead className={`${RIGHT.assigned} text-right`}>
            {t("capacity:matrix.assigned")}
          </TableHead>
          <TableHead className={`${RIGHT.reserve} text-right`}>
            {t("capacity:matrix.reserve")}
          </TableHead>
          <TableHead className={`${RIGHT.free} text-right`}>
            {t("capacity:matrix.free")}
          </TableHead>
          <TableHead className={RIGHT.status}>
            {t("capacity:matrix.status")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => {
          const r = result.get(m.userId);
          const assigned = rowTotal(allocations, m.userId);
          const free = r ? Math.max(0, r.jornada - r.reserveH - assigned) : 0;
          return (
            <TableRow key={m.userId} data-person={m.userId}>
              <TableCell className={`${LEFT} font-medium`}>{m.name}</TableCell>
              {streams.map((s) => {
                const hours = cellValue(allocations, s.id, m.userId);
                const share = r && r.jornada > 0 ? hours / r.jornada : 0;
                return (
                  <TableCell
                    key={s.id}
                    style={
                      hours > 0
                        ? {
                            backgroundColor: `color-mix(in srgb, ${streamColor(s.kind)} ${Math.round(Math.min(1, share) * 40)}%, transparent)`,
                          }
                        : undefined
                    }
                  >
                    <NumberField
                      // Remount when the saved value changes so the field
                      // follows reloads.
                      key={hours}
                      size="sm"
                      min={0}
                      max={24}
                      step={0.25}
                      smallStep={0.25}
                      locale={i18n.resolvedLanguage}
                      defaultValue={hours > 0 ? hours : undefined}
                      disabled={disabled}
                      onValueCommitted={(value) => {
                        const next = value ?? 0;
                        if (next !== hours) onChange(s.id, m.userId, next);
                      }}
                    >
                      <NumberFieldGroup>
                        <NumberFieldInput
                          className="min-w-14 text-center"
                          {...hoursInputProps(i18n.resolvedLanguage)}
                          aria-label={`${m.name} · ${s.name}`}
                          onKeyDown={(e) =>
                            e.key === "Enter" && e.currentTarget.blur()
                          }
                        />
                      </NumberFieldGroup>
                    </NumberField>
                  </TableCell>
                );
              })}
              <TableCell
                className={`${RIGHT.assigned} text-right tabular-nums`}
                data-total="row"
              >
                {formatHours(assigned)}
              </TableCell>
              <TableCell className={`${RIGHT.reserve} text-right tabular-nums`}>
                {formatHours(r?.reserveH ?? 0)}
              </TableCell>
              <TableCell className={`${RIGHT.free} text-right tabular-nums`}>
                {formatHours(free)}
              </TableCell>
              <TableCell className={RIGHT.status}>
                <span className="flex flex-wrap gap-1">
                  {r && r.overloadH > 0.005 ? (
                    <Badge variant="error" data-alert="overload">
                      {t("capacity:matrix.overload", {
                        hours: formatHours(r.overloadH),
                      })}
                    </Badge>
                  ) : null}
                  {r && r.overloadH <= 0.005 ? (
                    <Badge variant="success">
                      {t("capacity:matrix.withinDay")}
                    </Badge>
                  ) : null}
                </span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell className={LEFT}>
            {t("capacity:matrix.streamTotal")}
          </TableCell>
          {streams.map((s) => (
            <TableCell
              key={s.id}
              className="text-center tabular-nums"
              data-total="column"
            >
              {formatHours(columnTotal(allocations, s.id))}
            </TableCell>
          ))}
          <TableCell
            className={`${RIGHT.assigned} text-right tabular-nums`}
            data-total="grand"
          >
            {formatHours(grandTotal(allocations))}
          </TableCell>
          <TableCell className={RIGHT.reserve} />
          <TableCell className={RIGHT.free} />
          <TableCell className={RIGHT.status} />
        </TableRow>
      </TableFooter>
    </Table>
  );
}
