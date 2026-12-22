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
          <TableHead>{t("capacity:matrix.person")}</TableHead>
          {streams.map((s, i) => (
            <TableHead key={s.id} className="min-w-24">
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: streamColor(s.color, i) }}
                />
                <span className="truncate">{s.name}</span>
              </span>
            </TableHead>
          ))}
          <TableHead className="text-right">
            {t("capacity:matrix.assigned")}
          </TableHead>
          <TableHead className="text-right">
            {t("capacity:matrix.reserve")}
          </TableHead>
          <TableHead className="text-right">
            {t("capacity:matrix.free")}
          </TableHead>
          <TableHead>{t("capacity:matrix.status")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => {
          const r = result.get(m.userId);
          const assigned = rowTotal(allocations, m.userId);
          const free = r ? Math.max(0, r.jornada - r.reserveH - assigned) : 0;
          return (
            <TableRow key={m.userId} data-person={m.userId}>
              <TableCell className="font-medium">{m.name}</TableCell>
              {streams.map((s, i) => {
                const hours = cellValue(allocations, s.id, m.userId);
                const share = r && r.jornada > 0 ? hours / r.jornada : 0;
                return (
                  <TableCell
                    key={s.id}
                    style={
                      hours > 0
                        ? {
                            backgroundColor: `color-mix(in srgb, ${streamColor(s.color, i)} ${Math.round(Math.min(1, share) * 40)}%, transparent)`,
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
              <TableCell className="text-right tabular-nums" data-total="row">
                {formatHours(assigned)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatHours(r?.reserveH ?? 0)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatHours(free)}
              </TableCell>
              <TableCell>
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
          <TableCell>{t("capacity:matrix.streamTotal")}</TableCell>
          {streams.map((s) => (
            <TableCell
              key={s.id}
              className="text-center tabular-nums"
              data-total="column"
            >
              {formatHours(columnTotal(allocations, s.id))}
            </TableCell>
          ))}
          <TableCell className="text-right tabular-nums" data-total="grand">
            {formatHours(grandTotal(allocations))}
          </TableCell>
          <TableCell colSpan={3} />
        </TableRow>
      </TableFooter>
    </Table>
  );
}
