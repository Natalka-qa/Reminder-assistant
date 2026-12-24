import "server-only";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { zonedNow } from "@/lib/date";
import { shiftDate } from "@/lib/date/calendar-date";
import {
  cycleDateSchema,
  cycleSettingsSchema,
  daySignalSchema,
  periodInputSchema,
  type CycleSettingsInput,
} from "@/lib/validation/cycle";
import { DEFAULT_ACTIVITY_GROUPS } from "./cycle-activities";
import { CycleError } from "./cycle.errors";
import { forecastCycle, type MarkedPeriod } from "./cycle-forecast";
import {
  periodProblem,
  startToMove,
  type CalendarCycle,
  type PeriodMark,
} from "./cycle-marks";
import { loadPeriods } from "./cycle-periods";
import { PATTERN_DAYS, findPatterns } from "./cycle-patterns";
import { cycleRepository } from "./cycle.repository";

const DEFAULTS: CycleSettingsInput = {
  enabled: false,
  cycleDays: 28,
  periodDays: 5,
  remindAhead: false,
  activityGroups: DEFAULT_ACTIVITY_GROUPS,
  customWords: [],
};
const GONE = "That period is no longer marked.";
/** Periods one user may keep: 40 years of them. */
const PERIODS_MAX = 600;

function parse<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new CycleError(parsed.error.issues[0].message);
  return parsed.data;
}

function localToday(timezone: string): string {
  return zonedNow(timezone).toISODate()!;
}

/** Marking needs it switched on; deleting never does. */
async function requireEnabled(userId: string) {
  const settings = await cycleRepository.findSettings(userId);
  if (!settings?.enabled) {
    throw new CycleError("Cycle is off. Turn it on in Settings.");
  }
}

function check(
  period: MarkedPeriod,
  periods: PeriodMark[],
  timezone: string,
  id?: string,
) {
  const others = periods.filter((other) => other.id !== id);
  const problem = periodProblem(period, others, localToday(timezone));
  if (problem) throw new CycleError(problem);
}

/** Two devices marking the same day at once: the second finds it taken. */
async function saving<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new CycleError("Another period is already marked on these days.");
    }
    throw error;
  }
}

async function create(
  userId: string,
  period: MarkedPeriod,
  periods: PeriodMark[],
  timezone: string,
) {
  check(period, periods, timezone);
  if (periods.length >= PERIODS_MAX) {
    throw new CycleError("There are too many periods. Delete an old one.");
  }
  await saving(cycleRepository.createPeriod(userId, period));
}

async function change(
  userId: string,
  id: string,
  period: MarkedPeriod,
  periods: PeriodMark[],
  timezone: string,
) {
  check(period, periods, timezone, id);
  if (!(await saving(cycleRepository.updatePeriod(userId, id, period)))) {
    throw new CycleError(GONE);
  }
}

// sprint-29-tasks.md S29-02 — one user's cycle. Health data: read only for
// its owner, and never logged.
export const cycleService = {
  async isEnabled(userId: string) {
    return (await cycleRepository.findSettings(userId))?.enabled ?? false;
  },

  /** For Settings → Cycle; the periods are kept while it's off. */
  async getOverview(userId: string, timezone: string) {
    const today = localToday(timezone);
    const [settings, periods, logs] = await Promise.all([
      cycleRepository.findSettings(userId),
      cycleRepository.findPeriods(userId),
      cycleRepository.findLogs(userId, shiftDate(today, -PATTERN_DAYS), today),
    ]);
    // Nothing is kept without a settings row: turning it on makes one.
    return {
      settings: settings ?? DEFAULTS,
      periods,
      hasData: settings !== null,
      patterns: findPatterns(periods, logs, today),
    };
  },

  /** For the days `from`…`to`; null — it's off. */
  async getForCalendar(
    userId: string,
    timezone: string,
    from: string,
    to: string,
  ): Promise<CalendarCycle | null> {
    const settings = await cycleRepository.findSettings(userId);
    if (!settings?.enabled) return null;
    const today = localToday(timezone);
    // The days shown, and the year the patterns come from.
    const since = shiftDate(today, -PATTERN_DAYS);
    const [{ periods }, logs] = await Promise.all([
      loadPeriods(userId, today),
      cycleRepository.findLogs(
        userId,
        from < since ? from : since,
        to > today ? to : today,
      ),
    ]);
    const defaults = {
      cycleDays: settings.cycleDays,
      periodDays: settings.periodDays,
    };
    return {
      periods,
      defaults,
      periodDays: forecastCycle(periods, defaults, today).periodDays,
      logs: Object.fromEntries(
        logs
          .filter(({ date }) => date >= from && date <= to)
          .map(({ date, ...signals }) => [date, signals]),
      ),
      patterns: findPatterns(
        periods,
        logs.filter(({ date }) => date >= since),
        today,
      ),
    };
  },

  async saveSettings(userId: string, raw: unknown) {
    await cycleRepository.saveSettings(userId, parse(cycleSettingsSchema, raw));
  },

  /** "Period started" on a day; says whether a later start moved there. */
  async markStart(userId: string, timezone: string, rawDate: unknown) {
    const date = parse(cycleDateSchema, rawDate);
    await requireEnabled(userId);
    const periods = await cycleRepository.findPeriods(userId);
    const moved = startToMove(periods, date);
    if (moved) {
      const { id, endedOn } = moved;
      const period = { startedOn: date, endedOn };
      await change(userId, id, period, periods, timezone);
    } else {
      const period = { startedOn: date, endedOn: null };
      await create(userId, period, periods, timezone);
    }
    return { moved: moved !== null };
  },

  async markEnd(
    userId: string,
    timezone: string,
    id: string,
    rawDate: unknown,
  ) {
    const endedOn = parse(cycleDateSchema, rawDate);
    await requireEnabled(userId);
    const periods = await cycleRepository.findPeriods(userId);
    const period = periods.find((other) => other.id === id);
    if (!period) throw new CycleError(GONE);
    const { startedOn } = period;
    await change(userId, id, { startedOn, endedOn }, periods, timezone);
  },

  /** The form: a past one added (no id), or one corrected. */
  async savePeriod(
    userId: string,
    timezone: string,
    id: string | null,
    raw: unknown,
  ) {
    const period = parse(periodInputSchema, raw);
    await requireEnabled(userId);
    const periods = await cycleRepository.findPeriods(userId);
    if (id === null) await create(userId, period, periods, timezone);
    else await change(userId, id, period, periods, timezone);
  },

  async deletePeriod(userId: string, id: string) {
    if (!(await cycleRepository.deletePeriod(userId, id))) {
      throw new CycleError(GONE);
    }
  },

  async setSignal(userId: string, timezone: string, raw: unknown) {
    const { date, signal, level } = parse(daySignalSchema, raw);
    if (date > localToday(timezone)) {
      throw new CycleError("Only days up to today can be marked.");
    }
    await requireEnabled(userId);
    await cycleRepository.setSignal(userId, date, signal, level);
  },

  deleteEverything(userId: string) {
    return cycleRepository.deleteEverything(userId);
  },
};
