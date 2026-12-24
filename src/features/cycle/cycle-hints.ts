import {
  daysBetween,
  formatCalendarDate,
  shiftDate,
} from "@/lib/date/calendar-date";
import {
  MAX_CYCLE,
  MAX_PERIOD,
  MIN_CYCLE,
  cycleStatus,
  forecastCycle,
  knownPeriods,
  lastDay,
  usualOf,
  type CycleDefaults,
  type MarkedPeriod,
} from "./cycle-forecast";
import type { PeriodMark } from "./cycle-marks";
import type { CycleWarning } from "./cycle-planning";

// sprint-29-tasks.md S29-05 — one gentle question or remark at a time, on
// Home and in the calendar. Never a diagnosis.

export type DayOption = { label: string; date: string };

export type CycleQuestion =
  | { kind: "start"; title: string; detail: string | null; days: DayOption[] }
  | { kind: "end"; title: string; periodId: string; days: DayOption[] }
  | { kind: "unusual"; title: string; detail: string };

export type CycleHint =
  | CycleQuestion
  | {
      kind: "move";
      taskId: string;
      taskTitle: string;
      warning: CycleWarning;
    };

/** With what putting it away is remembered by, and for how long. */
export type Asked = {
  hint: CycleQuestion;
  key: string;
  /** Asked again from this day; null — never. */
  until: string | null;
};

const shortDay = (date: string) =>
  formatCalendarDate(date, { month: "short", day: "numeric" });

const NOT_YET_DAYS = 2;

/** "Did your period start?" — from the day it was expected. */
export function startQuestion(
  periods: PeriodMark[],
  defaults: CycleDefaults,
  today: string,
): Asked | null {
  const status = cycleStatus(periods, defaults, today);
  if (status.kind !== "due" && status.kind !== "late") return null;
  const next = forecastCycle(periods, defaults, today).windows.at(0);
  const last = knownPeriods(periods, today).at(-1);
  if (!next || !last || next.expected > today) return null;
  const late = status.kind === "late" ? status.daysLate : 0;
  return {
    hint: {
      kind: "start",
      title: "Did your period start?",
      detail:
        late > 0
          ? `It's ${late} ${late === 1 ? "day" : "days"} later than expected.`
          : null,
      days: [
        { label: "Today", date: today },
        { label: "Yesterday", date: shiftDate(today, -1) },
      ],
    },
    key: `start:${last.startedOn}`,
    until: shiftDate(today, NOT_YET_DAYS),
  };
}

/** Put away with "Still going", so it holds for that day (cycle-periods.ts). */
export function endKey({ startedOn }: MarkedPeriod): string {
  return `end:${startedOn}`;
}

/** "Has your period ended?" — once it's past its usual length. */
export function endQuestion(
  periods: PeriodMark[],
  defaults: CycleDefaults,
  today: string,
): Asked | null {
  const last = knownPeriods(periods, today).at(-1) as PeriodMark | undefined;
  if (!last || last.endedOn !== null) return null;
  const { periodDays } = forecastCycle(periods, defaults, today);
  const usualEnd = lastDay(last, undefined, periodDays);
  if (today <= usualEnd || daysBetween(last.startedOn, today) >= MAX_PERIOD) {
    return null;
  }
  const yesterday = shiftDate(today, -1);
  return {
    hint: {
      kind: "end",
      title: "Has your period ended?",
      periodId: last.id,
      days: [
        ...(usualEnd < yesterday
          ? [{ label: `On ${shortDay(usualEnd)}`, date: usualEnd }]
          : []),
        { label: "Yesterday", date: yesterday },
        { label: "Today", date: today },
      ],
    },
    key: endKey(last),
    until: shiftDate(today, 1),
  };
}

const ENOUGH = 3;
const RECENT = 6;
/** A cycle this many days off the usual is worth a word. */
const CYCLE_OFF = 8;
/** Bleeding longer than this is, whatever is usual. */
const LONG_PERIOD = 8;
/** About twice the usual: more likely a period nobody marked. */
const MISSED = 1.75;

const ONCE =
  "Travel, stress or being ill can do that. If it keeps happening, it may be worth mentioning to your doctor.";
const AGAIN =
  "It's not the first time lately. It may be worth mentioning to your doctor.";

type Measured = { startedOn: string; days: number };

/** Off the usual of the ones before it; `items` the newest first. */
function isOff(items: Measured[], index: number): boolean {
  const before = items.slice(index + 1, index + 1 + RECENT);
  if (before.length < ENOUGH) return false;
  const usual = usualOf(before.map(({ days }) => days));
  const { days } = items[index];
  return Math.abs(days - usual) >= CYCLE_OFF && days < usual * MISSED;
}

/** How long each cycle that has ended was, the newest first. */
function cyclesOf(known: MarkedPeriod[]): Measured[] {
  return known
    .slice(1)
    .map(({ startedOn }, index) => ({
      startedOn,
      days: daysBetween(known[index].startedOn, startedOn),
    }))
    .filter(({ days }) => days >= MIN_CYCLE && days <= MAX_CYCLE)
    .reverse();
}

/** A calm remark about the latest cycle or period; not two at once. */
export function unusualRemark(
  periods: PeriodMark[],
  today: string,
): Asked | null {
  const known = knownPeriods(periods, today);
  const last = known.at(-1);
  if (!last) return null;
  const remark = (name: string, title: string, again: boolean): Asked => ({
    hint: { kind: "unusual", title, detail: again ? AGAIN : ONCE },
    key: `${name}:${last.startedOn}`,
    until: null,
  });

  const length = ({ startedOn, endedOn }: MarkedPeriod) =>
    endedOn === null ? 0 : daysBetween(startedOn, endedOn) + 1;
  const days = length(last);
  if (days > LONG_PERIOD) {
    const longBefore = known
      .slice(-3, -1)
      .some((period) => length(period) > LONG_PERIOD);
    return remark("long", `This period lasted ${days} days`, longBefore);
  }

  const cycles = cyclesOf(known);
  if (cycles[0]?.startedOn !== last.startedOn || !isOff(cycles, 0)) {
    return null;
  }
  const usual = usualOf(cycles.slice(1, 1 + RECENT).map((cycle) => cycle.days));
  return remark(
    "cycle",
    `Your last cycle was ${cycles[0].days} days, usually about ${usual}`,
    isOff(cycles, 1) || isOff(cycles, 2),
  );
}
