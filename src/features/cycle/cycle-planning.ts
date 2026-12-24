import {
  formatCalendarDate,
  isoWeekday,
  shiftDate,
} from "@/lib/date/calendar-date";
import type { ForecastWindow } from "./cycle-forecast";
import type { ActivityMatch } from "./cycle-activities";
import { startRange, type CycleDayKind } from "./cycle-view";

// sprint-29-tasks.md S29-04 — a task planned for days a period is likely:
// what to say, and which days to offer instead.

export type LocalMoment = { date: string; time: string | null };

/** A task about to be saved, as the check needs it. */
export type PlannedTask = {
  title: string;
  /** Local days; one, or a series' coming ones. */
  dates: string[];
  time: string | null;
  durationMinutes: number;
  series: boolean;
  /** Saved already: asked about once, and its own time isn't "busy". */
  taskId?: string;
};

/**
 * The answer, sent with the save again: keep it, move the affected days of
 * a series, or it's been moved already. No answer — not asked yet.
 */
export type CycleChoice = "keep" | "move-days" | "moved";

export function cycleChoiceOf(value: unknown): CycleChoice | null {
  return value === "keep" || value === "move-days" || value === "moved"
    ? value
    : null;
}

/** What the dialog shows; plain data, it comes from a server action. */
export type CycleWarning = {
  activity: ActivityMatch;
  /** The planned days that may fall on a period, in order. */
  dates: string[];
  /** "Jan 12–16" — when it may start; null — it's going on now. */
  expected: string | null;
  /** One of several days: only some are affected. */
  series: boolean;
  /** One task: where to move it. Null — nowhere free soon. */
  move: LocalMoment | null;
  /** A series: how many of `dates` can be moved. */
  movableDays: number;
};

/** The days that count, from today on: marked, expected or possible. */
export function riskyDates(
  dates: string[],
  kinds: Map<string, CycleDayKind>,
  today: string,
): string[] {
  return dates.filter((date) => date >= today && kinds.has(date)).sort();
}

const SEARCH_DAYS = 7;

/**
 * The days to offer instead of `date`: from the second clear day after the
 * period (one to spare), a week of them. Without days in `taken` — the
 * series' own — and without weekends where the place is likely closed.
 */
export function clearDaysAfter(
  date: string,
  kinds: Map<string, CycleDayKind>,
  {
    taken = [],
    weekdaysOnly = false,
    until,
  }: {
    taken?: string[];
    weekdaysOnly?: boolean;
    /** A series: its last day so far — later ones will get their own. */
    until?: string;
  } = {},
): string[] {
  let first = date;
  while (kinds.has(first)) first = shiftDate(first, 1);
  return Array.from({ length: SEARCH_DAYS }, (_, index) =>
    shiftDate(first, index + 1),
  ).filter(
    (day) =>
      !kinds.has(day) &&
      !taken.includes(day) &&
      !(until !== undefined && day > until) &&
      !(weekdaysOnly && isoWeekday(day) > 5),
  );
}

/** When the period on `date` may start; null — it has already. */
export function expectedOn(
  date: string,
  windows: ForecastWindow[],
): string | null {
  const window = windows.find(
    ({ earliest, end }) => earliest <= date && date <= end,
  );
  return window ? startRange(window) : null;
}

export function shortDay(date: string): string {
  return formatCalendarDate(date, { month: "short", day: "numeric" });
}

/** "Jan 12, Jan 14 and Jan 16"; a long list is cut: "… and 3 more". */
export function dayList(dates: string[]): string {
  const days = dates.map(shortDay);
  if (days.length > 4) {
    return `${days.slice(0, 3).join(", ")} and ${days.length - 3} more`;
  }
  return days.length < 2
    ? days.join("")
    : `${days.slice(0, -1).join(", ")} and ${days.at(-1)}`;
}

/** The dialog's words. */
export function warningText(warning: CycleWarning): {
  title: string;
  lines: string[];
} {
  const { series, dates, expected, activity } = warning;
  const title = series
    ? "Your period may be around some of these days"
    : "Your period may be around this day";
  const lines = [
    expected ? `It may start ${expected}.` : "It may still be going on then.",
  ];
  if (series) lines.push(`Days affected: ${dayList(dates)}.`);
  if (activity === "DOCTOR") {
    lines.push(
      "Some visits and tests depend on the day of the cycle, so you may want to check with the clinic. If it's urgent, don't put it off.",
    );
  }
  return { title, lines };
}

/** Several tasks from one sentence, asked about once. */
export function mergeWarnings(warnings: CycleWarning[]): CycleWarning | null {
  if (warnings.length === 0) return null;
  return {
    ...warnings[0],
    dates: [...new Set(warnings.flatMap(({ dates }) => dates))].sort(),
    series: true,
    move: null,
    movableDays: warnings.reduce((sum, one) => sum + one.movableDays, 0),
  };
}
