import { daysBetween, shiftDate } from "@/lib/date/calendar-date";
import { knownPeriods, type MarkedPeriod } from "./cycle-forecast";
import type { DaySignals, Signal } from "./cycle-marks";

// sprint-29-tasks.md S29-05 — what tends to come back at the same time of
// the cycle. Said only when it has in at least three cycles, in most of the
// ones with marks, and clearly more than on other days.

export const PATTERN_DAYS = 365;

const MIN_CYCLES = 3;
const MIN_SHARE = 0.6;
/** This many times likelier than on any other days. */
const MIN_LIFT = 2;
const LONGEST = 3;
/** Days from the start: a week before, and the first five. */
const BEFORE = { first: -7, last: -1 };
const DURING = { first: 0, last: 4 };

export const PATTERN_SIGNALS: Record<
  Signal,
  { name: string; plural: boolean; counts: (level: number) => boolean }
> = {
  flow: { name: "Heavy flow", plural: false, counts: (level) => level === 3 },
  cramps: { name: "Cramps", plural: true, counts: () => true },
  headache: { name: "Headaches", plural: true, counts: () => true },
  mood: { name: "Low mood", plural: false, counts: (level) => level === 1 },
  energy: { name: "Low energy", plural: false, counts: (level) => level === 1 },
};

export type CyclePattern = {
  key: Signal;
  /** Days from the period's start, both included; -1 is the day before. */
  from: number;
  to: number;
  /** In how many of the cycles with anything marked around then. */
  hits: number;
  cycles: number;
};

export type DayLog = DaySignals & { date: string };

type Span = { from: number; to: number };

function spansIn({ first, last }: { first: number; last: number }): Span[] {
  const spans: Span[] = [];
  for (let length = 1; length <= LONGEST; length += 1) {
    // The nearest to the start first.
    for (let to = last; to - length + 1 >= first; to -= 1) {
      spans.push({ from: to - length + 1, to });
    }
  }
  return spans;
}

const SPANS = [...spansIn(BEFORE), ...spansIn(DURING)];

export function findPatterns(
  periods: MarkedPeriod[],
  logs: DayLog[],
  today: string,
): CyclePattern[] {
  if (logs.length === 0) return [];
  const logged = logs.map(({ date }) => date).sort();
  const starts = knownPeriods(periods, today)
    .map(({ startedOn }) => startedOn)
    .filter((start) =>
      logged.some((date) => {
        const offset = daysBetween(start, date);
        return offset >= BEFORE.first && offset <= DURING.last;
      }),
    );
  if (starts.length < MIN_CYCLES) return [];
  const daysInAll = daysBetween(logged[0], today) + 1;

  return (Object.keys(PATTERN_SIGNALS) as Signal[]).flatMap((key) => {
    const { counts } = PATTERN_SIGNALS[key];
    const days = new Set(
      logs
        .filter((log) => log[key] !== null && counts(log[key]))
        .map(({ date }) => date),
    );
    let best: CyclePattern | null = null;
    for (const span of SPANS) {
      const length = span.to - span.from + 1;
      const perCycle = starts.map(
        (start) =>
          Array.from({ length }, (_, index) =>
            shiftDate(start, span.from + index),
          ).filter((date) => days.has(date)).length,
      );
      const hits = perCycle.filter((count) => count > 0).length;
      const share = hits / starts.length;
      if (hits < MIN_CYCLES || share < MIN_SHARE) continue;
      // Would it show up as often in any other days this long?
      const inside = perCycle.reduce((sum, count) => sum + count, 0);
      const outside = Math.max(daysInAll - starts.length * length, 1);
      const rate = Math.min((days.size - inside) / outside, 1);
      const chance = 1 - (1 - rate) ** length;
      if (share < MIN_LIFT * chance) continue;
      // More cycles win; then the shorter span, which comes first.
      if (!best || hits > best.hits) {
        best = { key, ...span, hits, cycles: starts.length };
      }
    }
    return best ? [best] : [];
  });
}

function whenText({ from, to }: Span): string {
  if (to < 0) {
    if (from === to) {
      return from === -1
        ? "the day before your period"
        : `${-from} days before your period`;
    }
    return `${-to}–${-from} days before your period`;
  }
  return from === to
    ? `on day ${from + 1} of your period`
    : `on days ${from + 1}–${to + 1} of your period`;
}

/** "Headaches often come 1–2 days before your period". */
export function patternText(pattern: CyclePattern): string {
  const { name, plural } = PATTERN_SIGNALS[pattern.key];
  return `${name} often ${plural ? "come" : "comes"} ${whenText(pattern)}`;
}
