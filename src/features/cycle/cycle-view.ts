import { daysBetween, formatCalendarDate } from "@/lib/date/calendar-date";
import {
  cycleDaysBetween,
  cycleStatus,
  forecastCycle,
  type CycleDay,
  type ForecastWindow,
} from "./cycle-forecast";
import { dayMarks, type CalendarCycle } from "./cycle-marks";
import { PATTERN_SIGNALS } from "./cycle-patterns";

// sprint-29-tasks.md S29-03 — the cycle in words and marks, for the
// calendar's week and month.

export type CycleDayKind = CycleDay["kind"];

/** For a screen reader, after the day's name. */
export const CYCLE_DAY_WORDS: Record<CycleDayKind, string> = {
  period: "period",
  expected: "period expected",
  possible: "period possible",
};

/** The marked and forecast days from `from` to `to`; empty while it's off. */
export function cycleKinds(
  cycle: CalendarCycle | null,
  today: string,
  from: string,
  to: string,
): Map<string, CycleDayKind> {
  if (!cycle) return new Map();
  const { periods, defaults } = cycle;
  return new Map(
    cycleDaysBetween(periods, defaults, today, from, to).map(
      ({ date, kind }) => [date, kind],
    ),
  );
}

/** "Jan 14", "Jan 12–16", "Jan 30 – Feb 3": when it may start. */
export function startRange({
  earliest,
  latest,
}: Pick<ForecastWindow, "earliest" | "latest">): string {
  const day = (date: string) =>
    formatCalendarDate(date, { month: "short", day: "numeric" });
  if (earliest === latest) return day(earliest);
  return earliest.slice(0, 7) === latest.slice(0, 7)
    ? `${day(earliest)}–${Number(latest.slice(8))}`
    : `${day(earliest)} – ${day(latest)}`;
}

export type CycleLabel = { title: string; detail: string | null };

function todayTitle(
  status: ReturnType<typeof cycleStatus>,
  oneDay: boolean,
): string | null {
  switch (status.kind) {
    case "upcoming":
      return status.daysUntil === 1
        ? "Period expected tomorrow"
        : `Period expected in ${status.daysUntil} days`;
    case "due":
      return oneDay ? "Period expected today" : "Period may start any day";
    case "late":
      return status.daysLate === 1
        ? "1 day later than expected"
        : `${status.daysLate} days later than expected`;
    default:
      return null;
  }
}

/** What to say about a day; null — nothing in particular. */
export function cycleLabel(
  cycle: CalendarCycle,
  date: string,
  today: string,
): CycleLabel | null {
  const { periods, defaults, periodDays } = cycle;
  const { day } = dayMarks(periods, date, today, periodDays);
  if (day !== null) {
    return date > today
      ? { title: "Period expected", detail: `Day ${day}` }
      : { title: `Period · day ${day}`, detail: null };
  }

  const { windows, learning } = forecastCycle(periods, defaults, today);
  const about = (window: ForecastWindow) =>
    [`Start: ${startRange(window)}`, learning && "still learning"]
      .filter(Boolean)
      .join(" · ");

  if (date === today) {
    const next = windows.at(0);
    const status = cycleStatus(periods, defaults, today);
    const title = todayTitle(status, next?.earliest === next?.latest);
    if (title === null || !next) return null;
    // Late, it has no dates to name any more: any day from now.
    return { title, detail: status.kind === "late" ? null : about(next) };
  }

  const kind = cycleKinds(cycle, today, date, date).get(date);
  const window = windows.find(
    ({ earliest, end }) => earliest <= date && date <= end,
  );
  if (!kind || !window) return null;
  return {
    title: kind === "expected" ? "Period expected" : "Period possible",
    detail: about(window),
  };
}

/**
 * S29-05 — what often comes around this day, today or later: counted from
 * the period it's in, or the next one expected.
 */
export function patternsOn(
  cycle: CalendarCycle,
  date: string,
  today: string,
): string[] {
  if (cycle.patterns.length === 0 || date < today) return [];
  const { periods, defaults, periodDays } = cycle;
  const { day } = dayMarks(periods, date, today, periodDays);
  const offsets =
    day !== null
      ? [day - 1]
      : forecastCycle(periods, defaults, today).windows.map(({ expected }) =>
          daysBetween(expected, date),
        );
  return cycle.patterns
    .filter(({ from, to }) =>
      offsets.some((offset) => from <= offset && offset <= to),
    )
    .map(({ key }) => {
      const { name, plural } = PATTERN_SIGNALS[key];
      return `${name} often ${plural ? "come" : "comes"} around this time`;
    });
}
