import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type {
  ChecklistInput,
  ChecklistItemInput,
} from "@/lib/validation/checklist";
import type { ChecklistRole } from "./checklist-access";

type Db = PrismaClient | Prisma.TransactionClient;

const ORDER = [{ sortOrder: "asc" }, { createdAt: "asc" }] as const;
const ITEM_FIELDS = {
  id: true,
  text: true,
  note: true,
  url: true,
  priceCents: true,
  checked: true,
  sortOrder: true,
  createdAt: true,
  date: true,
  checkedAt: true,
  addedBy: { select: { id: true, name: true, email: true } },
  checkedBy: { select: { id: true, name: true, email: true } },
  editedAt: true,
  editedBy: { select: { id: true, name: true, email: true } },
} as const;

/** For "3/8" and whether others changed anything (itemChange). */
const ITEM_MARKS = {
  checked: true,
  createdAt: true,
  addedById: true,
  checkedAt: true,
  checkedById: true,
  editedAt: true,
  editedById: true,
} as const;

/**
 * sprint-27-tasks.md S27-01 — the one rule for who may open a list and work
 * with its items: its owner, or a member who accepted. An invitation alone
 * gives nothing.
 */
function accessibleTo(userId: string) {
  return {
    OR: [{ userId }, { members: { some: { userId } } }],
  } satisfies Prisma.ChecklistWhereInput;
}

/** This user's own membership, for personalView; empty for the owner. */
function ownMembership(userId: string) {
  return {
    where: { userId },
    select: {
      pinned: true,
      sortOrder: true,
      archivedAt: true,
      seenAt: true,
      notify: true,
    },
  } satisfies Prisma.Checklist$membersArgs;
}

/** What each person sets for themselves, on their own row. */
type PersonalFields = {
  pinned?: boolean;
  sortOrder?: number;
  archivedAt?: Date | null;
  seenAt?: Date;
  notify?: boolean;
};

export const checklistRepository = {
  /**
   * Own and shared lists, archived or not, with their items' check marks —
   * for "3/8". Unordered: the order is personal (checklist-access.ts).
   */
  findAccessible(userId: string, db: Db = prisma) {
    return db.checklist.findMany({
      where: accessibleTo(userId),
      include: {
        items: { select: ITEM_MARKS },
        members: ownMembership(userId),
        user: { select: { name: true, email: true } },
        _count: { select: { members: true } },
      },
    });
  },

  findAccessibleOne(userId: string, id: string, db: Db = prisma) {
    return db.checklist.findFirst({
      where: { id, ...accessibleTo(userId) },
      include: { members: ownMembership(userId) },
    });
  },

  findAccessibleWithItems(userId: string, id: string, db: Db = prisma) {
    return db.checklist.findFirst({
      where: { id, ...accessibleTo(userId) },
      include: {
        items: { select: ITEM_FIELDS, orderBy: [...ORDER] },
        members: ownMembership(userId),
        _count: { select: { members: true } },
      },
    });
  },

  /** An item, only if its list is open to this user. */
  findAccessibleItem(userId: string, itemId: string, db: Db = prisma) {
    return db.checklistItem.findFirst({
      where: { id: itemId, checklist: accessibleTo(userId) },
    });
  },

  /** After the last of the user's own and shared lists. */
  async nextSortOrder(userId: string, db: Db = prisma) {
    const own = await db.checklist.aggregate({
      where: { userId },
      _max: { sortOrder: true },
    });
    const shared = await db.checklistMember.aggregate({
      where: { userId },
      _max: { sortOrder: true },
    });
    return Math.max(own._max.sortOrder ?? -1, shared._max.sortOrder ?? -1) + 1;
  },

  create(
    userId: string,
    input: ChecklistInput,
    sortOrder: number,
    db: Db = prisma,
  ) {
    return db.checklist.create({ data: { userId, ...input, sortOrder } });
  },

  update(id: string, input: ChecklistInput, db: Db = prisma) {
    return db.checklist.update({ where: { id }, data: input });
  },

  /** Pin, order, archive — the owner's on the list, a member's on theirs. */
  async setPersonal(
    userId: string,
    list: { id: string; role: ChecklistRole },
    data: PersonalFields,
    db: Db = prisma,
  ) {
    if (list.role === "owner") {
      await db.checklist.update({ where: { id: list.id }, data });
      return;
    }
    await db.checklistMember.update({
      where: { checklistId_userId: { checklistId: list.id, userId } },
      data,
    });
  },

  delete(id: string, db: Db = prisma) {
    return db.checklist.delete({ where: { id } });
  },

  // --- Items --------------------------------------------------------------

  countItems(checklistId: string, db: Db = prisma) {
    return db.checklistItem.count({ where: { checklistId } });
  },

  async nextItemSortOrder(checklistId: string, db: Db = prisma) {
    const last = await db.checklistItem.aggregate({
      where: { checklistId },
      _max: { sortOrder: true },
    });
    return (last._max.sortOrder ?? -1) + 1;
  },

  createItems(
    checklistId: string,
    addedById: string,
    items: (ChecklistItemInput & { sortOrder: number })[],
    db: Db = prisma,
  ) {
    return db.checklistItem.createManyAndReturn({
      data: items.map((value) => ({ checklistId, addedById, ...value })),
      select: { id: true, text: true, url: true },
    });
  },

  updateItem(
    id: string,
    userId: string,
    input: ChecklistItemInput,
    now: Date,
    db: Db = prisma,
  ) {
    return db.checklistItem.update({
      where: { id },
      data: { ...input, editedById: userId, editedAt: now },
    });
  },

  /** S27-06 — false: changed or deleted while the shop's page loaded. */
  async fillFromLink(
    item: { id: string; text: string; url: string | null },
    data: { text: string; priceCents: number | null },
    db: Db = prisma,
  ): Promise<boolean> {
    const { count } = await db.checklistItem.updateMany({
      where: { id: item.id, text: item.text, url: item.url },
      data,
    });
    return count === 1;
  },

  /** Already so — nothing: whoever ticked it first stays. */
  setItemChecked(
    id: string,
    userId: string,
    checked: boolean,
    now: Date,
    db: Db = prisma,
  ) {
    return db.checklistItem.updateMany({
      where: { id, checked: !checked },
      data: checked
        ? { checked, checkedById: userId, checkedAt: now }
        : { checked, checkedById: null, checkedAt: null },
    });
  },

  setItemSortOrder(id: string, sortOrder: number, db: Db = prisma) {
    return db.checklistItem.update({ where: { id }, data: { sortOrder } });
  },

  deleteItem(id: string, db: Db = prisma) {
    return db.checklistItem.delete({ where: { id } });
  },

  uncheckAll(checklistId: string, db: Db = prisma) {
    return db.checklistItem.updateMany({
      where: { checklistId, checked: true },
      data: { checked: false, checkedById: null, checkedAt: null },
    });
  },

  deleteChecked(checklistId: string, db: Db = prisma) {
    return db.checklistItem.deleteMany({
      where: { checklistId, checked: true },
    });
  },

  /**
   * The list was changed (S27-04): pages open on it re-read. After the
   * change itself and in its transaction, so nothing in it is later.
   */
  touch(id: string, db: Db = prisma) {
    return db.checklist.update({
      where: { id },
      data: { changedAt: new Date() },
    });
  },
};
