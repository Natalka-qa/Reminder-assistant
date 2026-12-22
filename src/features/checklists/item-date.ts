import { formatCalendarDate } from "@/lib/date/calendar-date";

// sprint-27-tasks.md S27-03 — an item's optional day ("YYYY-MM-DD"): a
// concert, a trip. Shown only; nothing goes to the calendar.

/** The icon of an events list: its add row asks for a day, not a price. */
export const EVENTS_ICON = "🎟️";

/** "Sat, Dec 27"; with the year when it isn't `today`'s. */
export function itemDateLabel(date: string, today?: string): string {
  const otherYear =
    today !== undefined && date.slice(0, 4) !== today.slice(0, 4);
  return formatCalendarDate(date, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(otherYear ? { year: "numeric" } : {}),
  });
}
