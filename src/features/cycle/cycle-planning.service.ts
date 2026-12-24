import "server-only";
import {
  addMinutes,
  formatDateInZone,
  formatTimeInZone,
  zonedDateTimeToUtc,
  zonedNow,
} from "@/lib/date";
import { shiftDate } from "@/lib/date/calendar-date";
import { conflictService } from "@/features/scheduling/conflict.service";
import { occurrenceRepository } from "@/features/scheduling/occurrence.repository";
import { OccurrenceNotReschedulableError } from "@/features/scheduling/occurrence.errors";
import { occurrenceService } from "@/features/scheduling/occurrence.service";
import { isActionableOccurrenceStatus } from "@/features/scheduling/occurrence-status";
import { taskRepository } from "@/features/tasks/task.repository";
import { activityOf, type ActivityMatch } from "./cycle-activities";
import { forecastCycle } from "./cycle-forecast";
import {
  clearDaysAfter,
  expectedOn,
  riskyDates,
  type CycleWarning,
  type LocalMoment,
  type PlannedTask,
} from "./cycle-planning";
import { loadPeriods } from "./cycle-periods";
import { cycleKinds } from "./cycle-view";
import { cycleRepository } from "./cycle.repository";

/** Further than any forecast reaches: three cycles, 90 days at most each. */
const HORIZON_DAYS = 300;

/** The forecast as days, if this title is one to warn about. */
async function setup(userId: string, timezone: string, title: string) {
  const settings = await cycleRepository.findSettings(userId);
  if (!settings?.enabled) return null;
  const activity = activityOf(
    title,
    settings.activityGroups,
    settings.customWords,
  );
  if (!activity) return null;
  const today = zonedNow(timezone).toISODate()!;
  const { periods } = await loadPeriods(userId, today);
  const { windows, periodDays } = forecastCycle(periods, settings, today);
  const kinds = cycleKinds(
    { periods, defaults: settings, periodDays, logs: {}, patterns: [] },
    today,
    today,
    shiftDate(today, HORIZON_DAYS),
  );
  return { activity, today, windows, kinds };
}

/** The first of `days` with this time free, in tasks and Google. */
async function firstFree(
  userId: string,
  timezone: string,
  days: string[],
  task: Pick<PlannedTask, "time" | "durationMinutes" | "taskId">,
): Promise<LocalMoment | null> {
  const { time, taskId } = task;
  if (days.length === 0) return null;
  if (time === null) return { date: days[0], time };
  const options = days.flatMap((date) => {
    let start: Date;
    try {
      start = zonedDateTimeToUtc(date, time, timezone);
    } catch {
      return []; // the clocks skip this time that day
    }
    // A moment still takes its place: a zero length overlaps nothing.
    const end = addMinutes(start, Math.max(task.durationMinutes, 1));
    return [{ date, start, end }];
  });
  if (options.length === 0) return null;
  const [tasks, google] = await Promise.all([
    occurrenceRepository.findOverlapping(
      userId,
      options[0].start,
      options[options.length - 1].end,
      taskId ? { taskId } : undefined,
    ),
    conflictService.findExternalBusy(userId, () =>
      options.map(({ start, end }) => ({ start, end })),
    ),
  ]);
  const busy = [
    ...tasks.map((occurrence) => ({
      start: occurrence.scheduledStart,
      end: occurrence.scheduledEnd ?? occurrence.scheduledStart,
    })),
    ...(google.status === "checked" ? google.busy : []),
  ];
  const free = options.find(
    ({ start, end }) =>
      !busy.some((other) => other.start < end && other.end > start),
  );
  return free ? { date: free.date, time } : null;
}

/** A series can't have two days on one date: don't offer the ones it has. */
async function ownDays(userId: string, timezone: string, taskId?: string) {
  if (!taskId) return [];
  const days = await occurrenceRepository.findByTaskId(taskId, userId);
  return days.map(({ scheduledStart }) =>
    formatDateInZone(scheduledStart, timezone, "yyyy-LL-dd"),
  );
}

/** Clinics are mostly closed at weekends; the rest mostly aren't. */
const weekdaysOnly = (activity: ActivityMatch) => activity === "DOCTOR";

// sprint-29-tasks.md S29-04 — asked before a task is saved or moved. Costs
// one small query for everyone who hasn't switched the cycle on.
export const cyclePlanningService = {
  /** What to ask about before saving; null — nothing. */
  async check(
    userId: string,
    timezone: string,
    task: PlannedTask,
  ): Promise<CycleWarning | null> {
    const found = await setup(userId, timezone, task.title);
    if (!found) return null;
    const { activity, today, windows, kinds } = found;
    const dates = riskyDates(task.dates, kinds, today);
    if (dates.length === 0) return null;
    if (
      task.taskId &&
      (await cycleRepository.isTaskAcked(userId, task.taskId))
    ) {
      return null;
    }
    const options = {
      taken: task.series
        ? task.dates
        : await ownDays(userId, timezone, task.taskId),
      weekdaysOnly: weekdaysOnly(activity),
      until: task.series ? [...task.dates].sort().at(-1) : undefined,
    };
    return {
      activity,
      dates,
      expected: expectedOn(dates[0], windows),
      series: task.series,
      move: task.series
        ? null
        : await firstFree(
            userId,
            timezone,
            clearDaysAfter(dates[0], kinds, options),
            task,
          ),
      movableDays: task.series
        ? dates.filter(
            (date) => clearDaysAfter(date, kinds, options).length > 0,
          ).length
        : 0,
    };
  },

  /** S29-06 — the same about a task as it's saved now, for the bot. */
  async checkSaved(
    userId: string,
    timezone: string,
    taskId: string,
    now = new Date(),
  ): Promise<CycleWarning | null> {
    const task = await taskRepository.findByIdWithOccurrences(taskId, userId);
    if (!task?.active) return null;
    const open = task.occurrences.filter(
      ({ status, scheduledStart }) =>
        isActionableOccurrenceStatus(status) &&
        (scheduledStart >= now || !task.hasTime),
    );
    if (open.length === 0) return null;
    return this.check(userId, timezone, {
      taskId,
      title: task.title,
      dates: open.map(({ scheduledStart }) =>
        formatDateInZone(scheduledStart, timezone, "yyyy-LL-dd"),
      ),
      time: task.hasTime
        ? formatTimeInZone(open[0].scheduledStart, timezone)
        : null,
      durationMinutes: task.durationMinutes,
      series: task.recurrenceRule !== null,
    });
  },

  /** "Create anyway": this task isn't asked about again. */
  keepAnyway(userId: string, taskId: string) {
    return cycleRepository.ackTask(userId, taskId);
  },

  /**
   * "Move those days": each coming day of a saved series that may fall on a
   * period goes to the nearest free one after it — one after another, so two
   * never land on one day. A day with nowhere to go stays. Returns how many
   * moved.
   */
  async moveSeriesDays(
    userId: string,
    timezone: string,
    taskId: string,
  ): Promise<number> {
    const task = await taskRepository.findByIdWithOccurrences(taskId, userId);
    if (!task || task.recurrenceRule === null) return 0;
    const found = await setup(userId, timezone, task.title);
    if (!found) return 0;
    const { activity, today, kinds } = found;
    const days = task.occurrences.map((occurrence) => ({
      occurrence,
      date: formatDateInZone(occurrence.scheduledStart, timezone, "yyyy-LL-dd"),
    }));
    const taken = days.map(({ date }) => date);
    const until = [...taken].sort().at(-1);
    let moved = 0;
    for (const { occurrence, date } of days) {
      if (!isActionableOccurrenceStatus(occurrence.status)) continue;
      if (riskyDates([date], kinds, today).length === 0) continue;
      const time = task.hasTime
        ? formatTimeInZone(occurrence.scheduledStart, timezone)
        : null;
      const { durationMinutes } = task;
      const to = await firstFree(
        userId,
        timezone,
        clearDaysAfter(date, kinds, {
          taken,
          until,
          weekdaysOnly: weekdaysOnly(activity),
        }),
        { time, durationMinutes, taskId },
      );
      if (!to) continue;
      try {
        await occurrenceService.rescheduleOccurrence(
          userId,
          occurrence.id,
          timezone,
          { ...to, durationMinutes, confirmConflicts: true },
        );
      } catch (error) {
        // The task itself is saved: a day that can't move stays put.
        if (error instanceof OccurrenceNotReschedulableError) continue;
        throw error;
      }
      taken.push(to.date);
      moved += 1;
    }
    return moved;
  },
};
