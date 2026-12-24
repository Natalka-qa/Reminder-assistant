import "server-only";
import {
  formatDateInZone,
  formatTimeInZone,
  startOfLocalDate,
  zonedNow,
} from "@/lib/date";
import { shiftDate } from "@/lib/date/calendar-date";
import { occurrenceRepository } from "@/features/scheduling/occurrence.repository";
import { OccurrenceNotReschedulableError } from "@/features/scheduling/occurrence.errors";
import { occurrenceService } from "@/features/scheduling/occurrence.service";
import { taskRepository } from "@/features/tasks/task.repository";
import { activityOf } from "./cycle-activities";
import { CycleError } from "./cycle.errors";
import { forecastCycle } from "./cycle-forecast";
import {
  endQuestion,
  startQuestion,
  unusualRemark,
  type Asked,
  type CycleHint,
} from "./cycle-hints";
import type { PeriodMark } from "./cycle-marks";
import { loadPeriods } from "./cycle-periods";
import { riskyDates, shortDay, type CycleWarning } from "./cycle-planning";
import { cyclePlanningService } from "./cycle-planning.service";
import { cycleKinds } from "./cycle-view";
import { cycleRepository } from "./cycle.repository";

type Settings = NonNullable<
  Awaited<ReturnType<typeof cycleRepository.findSettings>>
>;

/** What the hints are about; null — it's off. */
async function load(userId: string, timezone: string) {
  const settings = await cycleRepository.findSettings(userId);
  if (!settings?.enabled) return null;
  const today = zonedNow(timezone).toISODate()!;
  return { settings, today, ...(await loadPeriods(userId, today)) };
}

type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

function questions({ periods, settings, today }: Loaded): Asked[] {
  return [
    endQuestion(periods, settings, today),
    startQuestion(periods, settings, today),
  ].filter((asked) => asked !== null);
}

type Found = {
  occurrenceId: string;
  taskId: string;
  title: string;
  warning: CycleWarning;
};

/**
 * The first task now on likely days of the period going on or the next one,
 * and not answered about: planned before the forecast moved, or before the
 * cycle was switched on. Later periods wait their turn.
 */
async function taskToMove(
  userId: string,
  timezone: string,
  settings: Settings,
  periods: PeriodMark[],
  today: string,
  taskId?: string,
): Promise<Found | null> {
  const { windows, periodDays } = forecastCycle(periods, settings, today);
  const until = windows.at(0)?.end;
  if (!until) return null;
  const kinds = cycleKinds(
    { periods, defaults: settings, periodDays, logs: {}, patterns: [] },
    today,
    today,
    until,
  );
  const now = new Date();
  const days = await occurrenceRepository.findOpenBetween(
    userId,
    now,
    startOfLocalDate(shiftDate(until, 1), timezone),
  );
  const byTask = new Map<string, typeof days>();
  for (const day of days) {
    const { task } = day;
    if (taskId !== undefined && task.id !== taskId) continue;
    const date = formatDateInZone(day.scheduledStart, timezone, "yyyy-LL-dd");
    if (riskyDates([date], kinds, today).length === 0) continue;
    if (
      !activityOf(task.title, settings.activityGroups, settings.customWords)
    ) {
      continue;
    }
    byTask.set(task.id, [...(byTask.get(task.id) ?? []), day]);
  }
  if (byTask.size === 0) return null;
  const acked = await cycleRepository.findAckedTasks(userId, [
    ...byTask.keys(),
  ]);
  for (const [id, found] of byTask) {
    if (acked.has(id)) continue;
    const [{ task, scheduledStart }] = found;
    const warning = await cyclePlanningService.check(userId, timezone, {
      taskId: id,
      title: task.title,
      dates: found.map((day) =>
        formatDateInZone(day.scheduledStart, timezone, "yyyy-LL-dd"),
      ),
      time: task.hasTime ? formatTimeInZone(scheduledStart, timezone) : null,
      durationMinutes: task.durationMinutes,
      series: task.recurrenceRule !== null,
    });
    if (warning) {
      return {
        occurrenceId: found[0].id,
        taskId: id,
        title: task.title,
        // A one-off task without a time moves only through its form.
        warning: task.hasTime ? warning : { ...warning, move: null },
      };
    }
  }
  return null;
}

// sprint-29-tasks.md S29-05 — costs one small query while the cycle is off.
export const cycleHintService = {
  /** The one thing to ask or say now; null — nothing. */
  async getHint(userId: string, timezone: string): Promise<CycleHint | null> {
    const loaded = await load(userId, timezone);
    if (!loaded) return null;
    const { settings, periods, today, dismissed } = loaded;
    const open = (asked: Asked | null) => asked && !dismissed.has(asked.key);
    const question = questions(loaded).find(open);
    if (question) return question.hint;

    const found = await taskToMove(userId, timezone, settings, periods, today);
    if (found) {
      const { taskId, title, warning } = found;
      return { kind: "move", taskId, taskTitle: title, warning };
    }
    const remark = unusualRemark(periods, today);
    return remark && open(remark) ? remark.hint : null;
  },

  /**
   * "Not yet", "Still going", "Got it". Which one is worked out here again,
   * by what kind was on the screen.
   */
  async dismiss(userId: string, timezone: string, kind: unknown) {
    const loaded = await load(userId, timezone);
    if (!loaded) return;
    const asked = [
      ...questions(loaded),
      unusualRemark(loaded.periods, loaded.today),
    ].find((one) => one?.hint.kind === kind);
    if (asked) {
      await cycleRepository.dismissHint(userId, asked.key, asked.until);
    }
  },

  /** "Move to …": says where it went, or how many days of a series did. */
  async moveTask(userId: string, timezone: string, taskId: string) {
    const loaded = await load(userId, timezone);
    const found =
      loaded &&
      (await taskToMove(
        userId,
        timezone,
        loaded.settings,
        loaded.periods,
        loaded.today,
        taskId,
      ));
    if (!found) throw new CycleError("This task has already changed.");
    if (found.warning.series) {
      const count = await cyclePlanningService.moveSeriesDays(
        userId,
        timezone,
        taskId,
      );
      if (count === 0) throw new CycleError("No free day nearby to move to.");
      return { message: count === 1 ? "Moved 1 day" : `Moved ${count} days` };
    }
    const to = found.warning.move;
    if (!to || to.time === null) {
      throw new CycleError("No free day nearby to move to.");
    }
    try {
      await occurrenceService.moveOccurrence(
        userId,
        found.occurrenceId,
        timezone,
        { date: to.date, time: to.time },
        true,
      );
    } catch (error) {
      if (error instanceof OccurrenceNotReschedulableError) {
        throw new CycleError(error.message);
      }
      throw error;
    }
    return { message: `Moved to ${shortDay(to.date)}, ${to.time}` };
  },

  async keepTask(userId: string, taskId: string) {
    if (!(await taskRepository.findById(taskId, userId))) {
      throw new CycleError("This task is gone.");
    }
    await cyclePlanningService.keepAnyway(userId, taskId);
  },
};
