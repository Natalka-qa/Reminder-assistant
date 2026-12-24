import type { ImportantDateKind } from "@prisma/client";
import { calendarDate, daysBetween } from "@/lib/date/calendar-date";

// sprint-28-tasks.md — when a yearly date comes next. Plain calendar days
// ("YYYY-MM-DD"): `today` is the user's local day, resolved by the caller.

export type YearlyDate = {
  month: number;
  day: number;
  /** The year it first happened; null — not known. */
  year: number | null;
};

export type YearlyDay = {
  date: string;
  /** Whole years since the first time; null — not known, or the first one. */
  years: number | null;
};

/** Without a year February 29 is a real day: some years have it. */
export function isRealYearlyDate({ month, day, year }: YearlyDate): boolean {
  return calendarDate(year ?? 2000, month, day) !== null;
}

/** Its day in `year`: February 29 falls on the 28th in a common year. */
export function dayInYear(
  { month, day }: Pick<YearlyDate, "month" | "day">,
  year: number,
): string {
  const date = calendarDate(year, month, day) ?? calendarDate(year, 2, 28);
  return date!;
}

function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

/**
 * Every day it falls on from `from` to `to`, both included. A date whose
 * first year is still ahead (a wedding next summer) isn't there before it.
 */
export function daysInRange(
  yearly: YearlyDate,
  from: string,
  to: string,
): YearlyDay[] {
  const days: YearlyDay[] = [];
  const firstYear = Math.max(yearOf(from), yearly.year ?? 0);
  for (let year = firstYear; year <= yearOf(to); year += 1) {
    const date = dayInYear(yearly, year);
    if (date < from || date > to) continue;
    const years = yearly.year === null ? 0 : year - yearly.year;
    days.push({ date, years: years > 0 ? years : null });
  }
  return days;
}

/** The next time it comes, today included. */
export function nextDay(
  yearly: YearlyDate,
  today: string,
): YearlyDay & { daysUntil: number } {
  const from = Math.max(yearOf(today), yearly.year ?? 0);
  const year = dayInYear(yearly, from) < today ? from + 1 : from;
  const date = dayInYear(yearly, year);
  const years = yearly.year === null ? 0 : year - yearly.year;
  return {
    date,
    years: years > 0 ? years : null,
    daysUntil: daysBetween(today, date),
  };
}

/** The list, the soonest first; on one day — by name. */
export function upcoming<T extends YearlyDate & { title: string }>(
  dates: T[],
  today: string,
): (T & { next: ReturnType<typeof nextDay> })[] {
  return dates
    .map((date) => ({ ...date, next: nextDay(date, today) }))
    .sort(
      (a, b) =>
        a.next.daysUntil - b.next.daysUntil || a.title.localeCompare(b.title),
    );
}

/** "Today", "Tomorrow", "In 21 days". */
export function daysUntilLabel(daysUntil: number): string {
  if (daysUntil === 0) return "Today";
  if (daysUntil === 1) return "Tomorrow";
  return `In ${daysUntil} days`;
}

/** "Turns 35" for a birthday, "10 years" for the rest; null — not known. */
export function yearsLabel(
  kind: ImportantDateKind,
  years: number | null,
): string | null {
  if (years === null) return null;
  if (kind === "BIRTHDAY") return `Turns ${years}`;
  return years === 1 ? "1 year" : `${years} years`;
}

export const KIND_ICONS: Record<ImportantDateKind, string> = {
  BIRTHDAY: "🎂",
  ANNIVERSARY: "💍",
  OTHER: "⭐",
};

/** A yearly date on one of its days, as the calendar and Home show it. */
export type DateOnDay = {
  id: string;
  date: string;
  title: string;
  icon: string;
  /** "Turns 35", "10 years"; null — not known. */
  years: string | null;
  href: string;
};

/** Everything that falls from `from` to `to`, by day, then by name. */
export function datesBetween(
  dates: (YearlyDate & {
    id: string;
    title: string;
    kind: ImportantDateKind;
  })[],
  from: string,
  to: string,
): DateOnDay[] {
  return dates
    .flatMap((yearly) =>
      daysInRange(yearly, from, to).map(({ date, years }) => ({
        id: yearly.id,
        date,
        title: yearly.title,
        icon: KIND_ICONS[yearly.kind],
        years: yearsLabel(yearly.kind, years),
        href: `/calendar/dates/${yearly.id}`,
      })),
    )
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
    );
}
