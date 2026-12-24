import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { ImportantDateInput } from "@/lib/validation/important-date";

// Changes go by id and owner in one query: someone else's id changes nothing.
export const importantDateRepository = {
  findAll(userId: string) {
    return prisma.importantDate.findMany({ where: { userId } });
  },

  findOwned(userId: string, id: string) {
    return prisma.importantDate.findFirst({ where: { id, userId } });
  },

  count(userId: string) {
    return prisma.importantDate.count({ where: { userId } });
  },

  create(
    userId: string,
    input: ImportantDateInput & {
      remindedOn?: string;
      remindFailures?: number;
    },
  ) {
    return prisma.importantDate.create({ data: { userId, ...input } });
  },

  async update(
    userId: string,
    id: string,
    input: ImportantDateInput & {
      remindedOn?: string;
      remindFailures?: number;
    },
  ) {
    const { count } = await prisma.importantDate.updateMany({
      where: { id, userId },
      data: input,
    });
    return count > 0;
  },

  /** S28-04 — everyone's dates on these days, with where to send. */
  findForReminders(days: { month: number; day: number }[]) {
    return prisma.importantDate.findMany({
      where: { OR: days.map(({ month, day }) => ({ month, day })) },
      include: {
        user: {
          select: {
            email: true,
            timezone: true,
            emailRemindersEnabled: true,
            telegramChatId: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  },

  /**
   * Takes today's reminder up; false when another run got there first. The
   * row must still be as it was read: not taken up today, or failed exactly
   * `seen.remindFailures` times.
   */
  async claimReminder(
    id: string,
    today: string,
    seen: { remindedOn: string | null; remindFailures: number },
  ): Promise<boolean> {
    const { count } = await prisma.importantDate.updateMany({
      where: { id, ...seen } satisfies Prisma.ImportantDateWhereInput,
      data: { remindedOn: today, remindFailures: 0 },
    });
    return count === 1;
  },

  async markReminderFailed(id: string, today: string, failures: number) {
    await prisma.importantDate.updateMany({
      where: { id, remindedOn: today },
      data: { remindFailures: failures },
    });
  },

  async delete(userId: string, id: string) {
    const { count } = await prisma.importantDate.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  },
};
