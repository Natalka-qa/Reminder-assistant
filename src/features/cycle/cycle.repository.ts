import { prisma } from "@/lib/db/prisma";
import type { CycleSettingsInput } from "@/lib/validation/cycle";
import { NO_SIGNALS, type Signal } from "./cycle-marks";
import type { MarkedPeriod } from "./cycle-forecast";

const PERIOD = { id: true, startedOn: true, endedOn: true } as const;

// Changes go by id and owner in one query: someone else's id changes nothing.
export const cycleRepository = {
  findSettings(userId: string) {
    return prisma.cycleSettings.findUnique({
      where: { userId },
      select: {
        enabled: true,
        cycleDays: true,
        periodDays: true,
        remindAhead: true,
        activityGroups: true,
        customWords: true,
      },
    });
  },

  async saveSettings(userId: string, input: CycleSettingsInput) {
    await prisma.cycleSettings.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
  },

  /** S29-06 — everyone who asked to be reminded ahead. */
  findForReminders() {
    return prisma.cycleSettings.findMany({
      where: { enabled: true, remindAhead: true },
      select: {
        userId: true,
        cycleDays: true,
        periodDays: true,
        remindedFor: true,
        remindFailures: true,
        user: {
          select: {
            email: true,
            timezone: true,
            emailRemindersEnabled: true,
            telegramChatId: true,
          },
        },
      },
    });
  },

  /**
   * Takes the reminder up; false when another run got there first. The row
   * must still be as it was read.
   */
  async claimReminder(
    userId: string,
    cycle: string,
    seen: { remindedFor: string | null; remindFailures: number },
  ): Promise<boolean> {
    const { count } = await prisma.cycleSettings.updateMany({
      where: { userId, enabled: true, remindAhead: true, ...seen },
      data: { remindedFor: cycle, remindFailures: 0 },
    });
    return count === 1;
  },

  async markReminderFailed(userId: string, cycle: string, failures: number) {
    await prisma.cycleSettings.updateMany({
      where: { userId, remindedFor: cycle },
      data: { remindFailures: failures },
    });
  },

  /** The newest first. */
  findPeriods(userId: string) {
    return prisma.period.findMany({
      where: { userId },
      select: PERIOD,
      orderBy: { startedOn: "desc" },
    });
  },

  async createPeriod(userId: string, period: MarkedPeriod) {
    await prisma.period.create({ data: { userId, ...period } });
  },

  async updatePeriod(userId: string, id: string, period: MarkedPeriod) {
    const { count } = await prisma.period.updateMany({
      where: { id, userId },
      data: period,
    });
    return count > 0;
  },

  async deletePeriod(userId: string, id: string) {
    const { count } = await prisma.period.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  },

  findLogs(userId: string, from: string, to: string) {
    return prisma.cycleDayLog.findMany({
      where: { userId, date: { gte: from, lte: to } },
      select: {
        date: true,
        flow: true,
        cramps: true,
        headache: true,
        mood: true,
        energy: true,
      },
    });
  },

  /** One signal at a time, so quick taps don't undo each other. */
  async setSignal(
    userId: string,
    date: string,
    signal: Signal,
    level: number | null,
  ) {
    await prisma.cycleDayLog.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, [signal]: level },
      update: { [signal]: level },
    });
    if (level === null) {
      await prisma.cycleDayLog.deleteMany({
        where: { userId, date, ...NO_SIGNALS },
      });
    }
  },

  async isTaskAcked(userId: string, taskId: string) {
    return (await prisma.cycleTaskAck.count({ where: { userId, taskId } })) > 0;
  },

  /** The task must be the user's own: the caller has just saved it. */
  async ackTask(userId: string, taskId: string) {
    await prisma.cycleTaskAck.createMany({
      data: [{ userId, taskId }],
      skipDuplicates: true,
    });
  },

  /** Of these, the ones answered with "Create anyway" or "Keep it". */
  async findAckedTasks(userId: string, taskIds: string[]) {
    const acks = await prisma.cycleTaskAck.findMany({
      where: { userId, taskId: { in: taskIds } },
      select: { taskId: true },
    });
    return new Set(acks.map(({ taskId }) => taskId));
  },

  /** The hints put away on `today`. */
  async findDismissed(userId: string, today: string) {
    const rows = await prisma.cycleHintDismissal.findMany({
      where: { userId, OR: [{ until: null }, { until: { gt: today } }] },
      select: { key: true },
    });
    return new Set(rows.map(({ key }) => key));
  },

  async dismissHint(userId: string, key: string, until: string | null) {
    await prisma.cycleHintDismissal.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, until },
      update: { until },
    });
  },

  async deleteEverything(userId: string) {
    await prisma.$transaction([
      prisma.cycleHintDismissal.deleteMany({ where: { userId } }),
      prisma.cycleTaskAck.deleteMany({ where: { userId } }),
      prisma.cycleDayLog.deleteMany({ where: { userId } }),
      prisma.period.deleteMany({ where: { userId } }),
      prisma.cycleSettings.deleteMany({ where: { userId } }),
    ]);
  },
};
