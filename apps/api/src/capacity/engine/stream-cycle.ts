import { diffDays } from "./dates";

export type StreamCycle = {
  start: string;
  end: string;
  /** True when the stream has its own dates; false = general cycle. */
  ownDates: boolean;
  projectedEnd: string | null;
  late: boolean;
  lateDays: number;
};

/**
 * Window a stream is measured against: its own start/end if it has them,
 * else the account's general cycle. The projected end is the manual one, or
 * the latest due date among open tasks; past the end means late (red).
 */
export function streamCycle(
  stream: {
    startDate: string | null;
    endDate: string | null;
    projectedEnd: string | null;
  },
  cycle: { start: string; end: string },
  latestOpenDue: string | null,
): StreamCycle {
  const start = stream.startDate ?? cycle.start;
  const end = stream.endDate ?? cycle.end;
  const projectedEnd = stream.projectedEnd ?? latestOpenDue;
  const late = projectedEnd !== null && projectedEnd > end;
  return {
    start,
    end,
    ownDates: stream.startDate !== null || stream.endDate !== null,
    projectedEnd,
    late,
    lateDays: late && projectedEnd ? diffDays(end, projectedEnd) : 0,
  };
}
