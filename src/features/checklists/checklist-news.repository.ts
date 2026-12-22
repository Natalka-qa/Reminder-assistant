import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

// sprint-27-tasks.md S27-05 — who hears in Telegram about a shared list's
// changes, and what changed.

type Db = PrismaClient | Prisma.TransactionClient;

const PERSON = { id: true, name: true, email: true } as const;
const LISTENER = {
  archivedAt: true,
  seenAt: true,
  notify: true,
  notifiedAt: true,
  user: { select: { ...PERSON, telegramChatId: true } },
} as const;

export const checklistNewsRepository = {
  /** The list with its owner's and members' own settings, no items. */
  findListeners(checklistId: string, db: Db = prisma) {
    return db.checklist.findUnique({
      where: { id: checklistId },
      select: {
        id: true,
        title: true,
        icon: true,
        userId: true,
        ...LISTENER,
        members: { select: LISTENER },
      },
    });
  },

  findItems(checklistId: string, db: Db = prisma) {
    return db.checklistItem.findMany({
      where: { checklistId },
      select: {
        text: true,
        priceCents: true,
        createdAt: true,
        checkedAt: true,
        editedAt: true,
        addedById: true,
        checkedById: true,
        editedById: true,
        addedBy: { select: PERSON },
        checkedBy: { select: PERSON },
        editedBy: { select: PERSON },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  },

  /**
   * Moves the person's last message from `from` to `to`; false — another
   * change at the same moment already did, and sends it.
   */
  async moveNotifiedAt(
    list: { id: string; userId: string },
    userId: string,
    from: Date | null,
    to: Date | null,
    db: Db = prisma,
  ): Promise<boolean> {
    const { count } =
      userId === list.userId
        ? await db.checklist.updateMany({
            where: { id: list.id, notifiedAt: from },
            data: { notifiedAt: to },
          })
        : await db.checklistMember.updateMany({
            where: { checklistId: list.id, userId, notifiedAt: from },
            data: { notifiedAt: to },
          });
    return count === 1;
  },

  async hasTelegram(userId: string, db: Db = prisma): Promise<boolean> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { telegramChatId: true },
    });
    return Boolean(user?.telegramChatId);
  },
};
