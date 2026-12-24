import { daysBetween, shiftDate } from "@/lib/date/calendar-date";

// sprint-29-tasks.md S29-01 — when the next period may start, learned from
// the ones marked. Plain calendar days ("YYYY-MM-DD"): `today` is the user's
// local day, resolved by the caller. An estimate for planning, never for
// contraception: no fertile days here.

export type MarkedPeriod = {
  startedOn: string;
  /** The last day, included; null — not marked. */
  endedOn: string | null;
  /** S29-05 — not ended, and "Still going" was the answer on this day. */
  goingOn?: string;
};

/** What the user set, used while there are few marks. */
export type CycleDefaults = { cycleDays: number; periodDays: number };

export type ForecastWindow = {
  /** The likeliest first day. */
  expected: string;
  /** The first day may be anywhere from `earliest` to `latest`. */
  earliest: string;
  latest: string;
  /** The last day it may still be going on. */
  end: string;
};

export type CycleForecast = {
  /** Fewer than three cycles known: mostly the user's own settings. */
  learning: boolean;
  cycleDays: number;
  periodDays: number;
  /** The next ones, the soonest first; empty with nothing to go by. */
  windows: ForecastWindow[];
};

export type CycleStatus =
  | { kind: "none" }
  | { kind: "period"; day: number }
  | { kind: "upcoming"; daysUntil: number }
  /** Any day now: inside the window. */
  | { kind: "due" }
  | { kind: "late"; daysLate: number }
  /** A whole cycle late: most likely marks were missed, so no guessing. */
  | { kind: "lapsed" };

export type CycleDay = {
  date: string;
  /** Marked; expected; or only possible, at the edges of the window. */
  kind: "period" | "expected" | "possible";
};

const RECENT = 6;
const ENOUGH = 3;
const WINDOWS_AHEAD = 3;
/** Each older cycle counts for this much of the one after it. */
const FADE = 0.85;
// Outside these it isn't one cycle: spotting marked as a period, or months
// without marks.
export const MIN_CYCLE = 15;
export const MAX_CYCLE = 90;
// With under three cycles nothing outvotes a missed mark (28 + 28 = 56), so
// a gap this long waits for more.
const MAX_LEARNING_CYCLE = 45;
/** Longer than this it isn't one period. */
export const MAX_PERIOD = 14;
const LEARNING_MARGIN = 3;
const MAX_MARGIN = 7;

type Weighted = { value: number; weight: number };

/** `values` newest first. */
function weigh(values: number[]): Weighted[] {
  return values.map((value, index) => ({ value, weight: FADE ** index }));
}

/** The smallest value with at least `share` of the weight up to it. */
function quantile(items: Weighted[], share: number): number {
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, item) => sum + item.weight, 0);
  let seen = 0;
  for (const item of sorted) {
    seen += item.weight;
    if (seen >= total * share) return item.value;
  }
  return sorted[sorted.length - 1].value;
}

/** The usual one of several, the newest first; recent ones count for more. */
export function usualOf(values: number[]): number {
  return quantile(weigh(values), 0.5);
}

/**
 * The usual length. From three on — a median, so one unusual cycle doesn't
 * move it; before that — the average with what the user set.
 */
function usual(recent: number[], fallback: number): number {
  if (recent.length >= ENOUGH) return usualOf(recent);
  const all = [...recent, fallback];
  return Math.round(all.reduce((sum, value) => sum + value, 0) / all.length);
}

/** Up to today, the oldest first. */
export function knownPeriods(
  periods: MarkedPeriod[],
  today: string,
): MarkedPeriod[] {
  return periods
    .filter((period) => period.startedOn <= today)
    .sort((a, b) => a.startedOn.localeCompare(b.startedOn));
}

/** Days from each start to the next, the newest first. */
function cycleLengths(known: MarkedPeriod[]): number[] {
  return known
    .slice(1)
    .map((period, index) =>
      daysBetween(known[index].startedOn, period.startedOn),
    )
    .filter((days) => days >= MIN_CYCLE && days <= MAX_CYCLE)
    .reverse();
}

function periodLengths(known: MarkedPeriod[]): number[] {
  return known
    .flatMap(({ startedOn, endedOn }) =>
      endedOn === null ? [] : [daysBetween(startedOn, endedOn) + 1],
    )
    .filter((days) => days >= 1 && days <= MAX_PERIOD)
    .reverse();
}

function learn(known: MarkedPeriod[], defaults: CycleDefaults) {
  const lengths = cycleLengths(known);
  const learning = lengths.length < ENOUGH;
  const recent = learning
    ? lengths.filter((days) => days <= MAX_LEARNING_CYCLE)
    : lengths.slice(0, RECENT);
  const cycleDays = usual(recent, defaults.cycleDays);
  // How far most recent cycles were from the usual one.
  const margin = learning
    ? LEARNING_MARGIN
    : Math.min(
        quantile(weigh(recent.map((days) => Math.abs(days - cycleDays))), 0.7),
        MAX_MARGIN,
      );
  const periodDays = usual(
    periodLengths(known).slice(0, RECENT),
    defaults.periodDays,
  );
  return { learning, cycleDays, periodDays, margin };
}

export function forecastCycle(
  periods: MarkedPeriod[],
  defaults: CycleDefaults,
  today: string,
): CycleForecast {
  const known = knownPeriods(periods, today);
  const { learning, cycleDays, periodDays, margin } = learn(known, defaults);
  const forecast = { learning, cycleDays, periodDays };

  const last = known.at(-1);
  if (!last) return { ...forecast, windows: [] };
  const due = shiftDate(last.startedOn, cycleDays);
  if (daysBetween(due, today) > cycleDays) return { ...forecast, windows: [] };

  // It hasn't started before today, or it would be marked: a late one may
  // come any day from now, and the ones after it move along.
  const notBeforeToday = (date: string) => (date < today ? today : date);
  const first = notBeforeToday(due);
  // Once late, even a steady cycle has no one day to name.
  const base = due < today ? Math.max(margin, LEARNING_MARGIN) : margin;
  const windows = Array.from({ length: WINDOWS_AHEAD }, (_, index) => {
    const expected = shiftDate(first, index * cycleDays);
    // Each cycle further ahead adds its own uncertainty.
    const spread = Math.min(
      Math.round(base * Math.sqrt(index + 1)),
      MAX_MARGIN,
    );
    const latest = shiftDate(expected, spread);
    return {
      expected,
      earliest: notBeforeToday(shiftDate(expected, -spread)),
      latest,
      end: shiftDate(latest, periodDays - 1),
    };
  });
  return { ...forecast, windows };
}

/**
 * Its last day: as marked, or the usual length when not — cut short by the
 * next one's start.
 */
export function lastDay(
  period: MarkedPeriod,
  next: MarkedPeriod | undefined,
  periodDays: number,
): string {
  const { startedOn, endedOn, goingOn } = period;
  const usual = shiftDate(startedOn, periodDays - 1);
  const end = endedOn ?? (goingOn && goingOn > usual ? goingOn : usual);
  return next && next.startedOn <= end ? shiftDate(next.startedOn, -1) : end;
}

export function cycleStatus(
  periods: MarkedPeriod[],
  defaults: CycleDefaults,
  today: string,
): CycleStatus {
  const known = knownPeriods(periods, today);
  const last = known.at(-1);
  if (!last) return { kind: "none" };

  const { cycleDays, periodDays, margin } = learn(known, defaults);
  if (today <= lastDay(last, undefined, periodDays)) {
    return { kind: "period", day: daysBetween(last.startedOn, today) + 1 };
  }
  const daysUntil = daysBetween(today, shiftDate(last.startedOn, cycleDays));
  if (daysUntil > margin) return { kind: "upcoming", daysUntil };
  if (daysUntil >= -margin) return { kind: "due" };
  if (-daysUntil <= cycleDays) return { kind: "late", daysLate: -daysUntil };
  return { kind: "lapsed" };
}

/** Marked and forecast days from `from` to `to`, both included, in order. */
export function cycleDaysBetween(
  periods: MarkedPeriod[],
  defaults: CycleDefaults,
  today: string,
  from: string,
  to: string,
): CycleDay[] {
  const { periodDays, windows } = forecastCycle(periods, defaults, today);
  const known = knownPeriods(periods, today);
  const days = new Map<string, CycleDay["kind"]>();
  const mark = (first: string, last: string, kind: CycleDay["kind"]) => {
    const end = last < to ? last : to;
    for (
      let date = first > from ? first : from;
      date <= end;
      date = shiftDate(date, 1)
    ) {
      days.set(date, kind);
    }
  };

  // The surer ones last, over the rest.
  for (const { earliest, end } of windows) mark(earliest, end, "possible");
  for (const { expected } of windows) {
    mark(expected, shiftDate(expected, periodDays - 1), "expected");
  }
  known.forEach((period, index) => {
    const end = lastDay(period, known[index + 1], periodDays);
    // Still going: the days ahead are a guess, not a mark.
    if (end > today) mark(shiftDate(today, 1), end, "expected");
    mark(period.startedOn, end < today ? end : today, "period");
  });

  return [...days]
    .map(([date, kind]) => ({ date, kind }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
