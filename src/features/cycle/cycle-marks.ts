import { daysBetween } from "@/lib/date/calendar-date";
import {
  MAX_PERIOD,
  lastDay,
  type CycleDefaults,
  type MarkedPeriod,
} from "./cycle-forecast";
import type { CyclePattern } from "./cycle-patterns";

// sprint-29-tasks.md S29-02 — what can be marked on a day, and whether a
// period's days make sense. Local calendar days, like cycle-forecast.ts.

export type PeriodMark = MarkedPeriod & { id: string };

export type Signal = "flow" | "cramps" | "headache" | "mood" | "energy";
export type SignalLevel = 1 | 2 | 3;
export type DaySignals = Record<Signal, number | null>;

const STRENGTH = ["Mild", "Medium", "Strong"] as const;

/** Each signal's three levels, 1 to 3. */
export const SIGNALS: {
  key: Signal;
  label: string;
  levels: readonly [string, string, string];
}[] = [
  { key: "flow", label: "Flow", levels: ["Light", "Medium", "Heavy"] },
  { key: "cramps", label: "Cramps", levels: STRENGTH },
  { key: "headache", label: "Headache", levels: STRENGTH },
  { key: "mood", label: "Mood", levels: ["Low", "Okay", "Good"] },
  { key: "energy", label: "Energy", levels: ["Low", "Okay", "High"] },
];

export const NO_SIGNALS: DaySignals = {
  flow: null,
  cramps: null,
  headache: null,
  mood: null,
  energy: null,
};

/** "Cramps: strong · Mood: good"; empty — nothing marked. */
export function signalsSummary(signals: DaySignals): string {
  return SIGNALS.flatMap(({ key, label, levels }) => {
    const level = signals[key];
    return level === null
      ? []
      : [`${label}: ${levels[level - 1].toLowerCase()}`];
  }).join(" · ");
}

/** What the calendar needs; `logs` by day, only the ones shown. */
export type CalendarCycle = {
  periods: PeriodMark[];
  defaults: CycleDefaults;
  /** The usual length, for a period whose end isn't marked. */
  periodDays: number;
  logs: Record<string, DaySignals>;
  /** S29-05 — what tends to repeat, from all the days marked. */
  patterns: CyclePattern[];
};

export type DayMarks = {
  /** The period this day belongs to and which day of it; null — none. */
  period: PeriodMark | null;
  day: number | null;
  /** "Period started" makes sense here. */
  canStart: boolean;
  /** The one "Period ended" would end here. */
  canEnd: PeriodMark | null;
};

/** The latest one begun by `date`. */
function begunBy(periods: PeriodMark[], date: string): PeriodMark | null {
  return periods.reduce<PeriodMark | null>(
    (latest, period) =>
      period.startedOn <= date &&
      (latest === null || period.startedOn > latest.startedOn)
        ? period
        : latest,
    null,
  );
}

export function dayMarks(
  periods: PeriodMark[],
  date: string,
  today: string,
  periodDays: number,
): DayMarks {
  const last = begunBy(periods, date);
  const age = last ? daysBetween(last.startedOn, date) : null;
  const covers = last !== null && date <= lastDay(last, undefined, periodDays);
  // For two weeks from its start a day is about that period's end — also
  // to put it later than marked; after that, about the next one's start.
  const near = age !== null && age < MAX_PERIOD;
  const open = date <= today;
  return {
    period: covers ? last : null,
    day: covers && age !== null ? age + 1 : null,
    canStart: open && !near,
    canEnd: open && near && last?.endedOn !== date ? last : null,
  };
}

/**
 * The one to move when its start is marked on `date`: a period begun a few
 * days later is this one, first marked late. Null — a new one.
 */
export function startToMove(
  periods: PeriodMark[],
  date: string,
): PeriodMark | null {
  return (
    periods
      .filter(({ startedOn }) => {
        const days = daysBetween(date, startedOn);
        return days > 0 && days < MAX_PERIOD;
      })
      .sort((a, b) => a.startedOn.localeCompare(b.startedOn))[0] ?? null
  );
}

/** What's wrong with these days, for the user; null — nothing. */
export function periodProblem(
  { startedOn, endedOn }: MarkedPeriod,
  others: MarkedPeriod[],
  today: string,
): string | null {
  if (startedOn > today || (endedOn !== null && endedOn > today)) {
    return "Only days up to today can be marked.";
  }
  if (endedOn !== null && endedOn < startedOn) {
    return "The last day can't be before the first.";
  }
  if (endedOn !== null && daysBetween(startedOn, endedOn) >= MAX_PERIOD) {
    return `A period can be marked for up to ${MAX_PERIOD} days.`;
  }
  const end = endedOn ?? startedOn;
  const overlaps = others.some(
    (other) =>
      other.startedOn <= end && (other.endedOn ?? other.startedOn) >= startedOn,
  );
  return overlaps ? "Another period is already marked on these days." : null;
}
