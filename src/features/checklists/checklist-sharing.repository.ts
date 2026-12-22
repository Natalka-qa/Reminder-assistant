import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

// sprint-27-tasks.md S27-02 — invitations to a list and its members.

type Db = PrismaClient | Prisma.TransactionClient;

const PERSON = { id: true, name: true, email: true } as const;

export const checklistSharingRepository = {
  findPeople(checklistId: string, db: Db = prisma) {
    return db.checklist.findUniqueOrThrow({
      where: { id: checklistId },
      select: {
        user: { select: PERSON },
        members: {
          select: { user: { select: PERSON } },
          orderBy: { createdAt: "asc" },
        },
        invites: {
          select: { id: true, email: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },

  /** In the user's lists, or owning a list they're in — not themselves. */
  findContacts(userId: string, db: Db = prisma) {
    return db.user.findMany({
      where: {
        id: { not: userId },
        OR: [
          { sharedLists: { some: { checklist: { userId } } } },
          { checklists: { some: { members: { some: { userId } } } } },
        ],
      },
      select: { name: true, email: true },
      orderBy: { email: "asc" },
    });
  },

  findTelegramChat(email: string, db: Db = prisma) {
    return db.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { telegramChatId: true },
    });
  },

  /** false — this email was already invited to the list. */
  async createInvite(
    checklistId: string,
    email: string,
    db: Db = prisma,
  ): Promise<boolean> {
    const { count } = await db.checklistInvite.createMany({
      data: [{ checklistId, email }],
      skipDuplicates: true,
    });
    return count === 1;
  },

  /** Invitations to this email, with the list and who invites. */
  findInvitesFor(email: string, db: Db = prisma) {
    return db.checklistInvite.findMany({
      where: { email },
      select: {
        id: true,
        checklistId: true,
        checklist: {
          select: {
            title: true,
            icon: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  },

  findInvite(id: string, db: Db = prisma) {
    return db.checklistInvite.findUnique({
      where: { id },
      include: { checklist: { select: { userId: true } } },
    });
  },

  /** false — already gone: cancelled, or answered on another device. */
  async deleteInvite(id: string, db: Db = prisma): Promise<boolean> {
    const { count } = await db.checklistInvite.deleteMany({ where: { id } });
    return count === 1;
  },

  addMember(
    checklistId: string,
    userId: string,
    sortOrder: number,
    now: Date,
    db: Db = prisma,
  ) {
    return db.checklistMember.upsert({
      where: { checklistId_userId: { checklistId, userId } },
      create: { checklistId, userId, sortOrder, seenAt: now },
      update: {},
    });
  },

  /** S27-04 — from the first person joining, the owner sees what's new. */
  startOwnerSeen(checklistId: string, now: Date, db: Db = prisma) {
    return db.checklist.updateMany({
      where: { id: checklistId, seenAt: null },
      data: { seenAt: now },
    });
  },

  deleteMember(checklistId: string, userId: string, db: Db = prisma) {
    return db.checklistMember.deleteMany({ where: { checklistId, userId } });
  },

  /** Their tasks stay, without the list they can't open any more. */
  unlinkTasks(checklistId: string, userId: string, db: Db = prisma) {
    return db.task.updateMany({
      where: { checklistId, userId },
      data: { checklistId: null },
    });
  },
};
