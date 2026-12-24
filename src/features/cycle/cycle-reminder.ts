import { daysBetween } from "@/lib/date/calendar-date";
import {
  cycleStatus,
  forecastCycle,
  knownPeriods,
  type CycleDefaults,
  type MarkedPeriod,
} from "./cycle-forecast";

/** sprint-29-tasks.md S29-06. */
export const REMIND_DAYS_AHEAD = 2;

/**
 * The cycle to remind of today, named by the start of its last period:
 * the next one is expected within two days, and isn't late. Null — none.
 */
export function cycleToRemind(
  periods: MarkedPeriod[],
  defaults: CycleDefaults,
  today: string,
): string | null {
  const last = knownPeriods(periods, today).at(-1);
  const next = forecastCycle(periods, defaults, today).windows.at(0);
  if (!last || !next) return null;
  const { kind } = cycleStatus(periods, defaults, today);
  if (kind !== "upcoming" && kind !== "due") return null;
  const daysUntil = daysBetween(today, next.expected);
  // On the day itself, or after it, there's nothing "ahead" any more.
  return daysUntil >= 1 && daysUntil <= REMIND_DAYS_AHEAD
    ? last.startedOn
    : null;
}
