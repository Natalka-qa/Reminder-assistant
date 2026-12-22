// sprint-27-tasks.md S27-01 — a list as one of its people sees it. Items
// are everyone's; the name, icon, currency and deleting are the owner's;
// pin, order, archive and what's been seen are each person's own.

export type ChecklistRole = "owner" | "member";

type Personal = {
  pinned: boolean;
  sortOrder: number;
  archivedAt: Date | null;
  /** S27-04 — up to when they've seen the list's changes. */
  seenAt: Date | null;
  /** S27-05 — Telegram messages about others' changes. */
  notify: boolean;
};

/**
 * A row read for `userId` (with only their own membership in `members`) →
 * the list with their pin, order and archive, and their role.
 */
export function personalView<T extends Personal & { userId: string }>(
  userId: string,
  row: T & { members: readonly Personal[] },
): Omit<T, "members"> & Personal & { role: ChecklistRole } {
  const { members, ...list } = row;
  if (row.userId === userId) return { ...list, role: "owner" };
  const own = members.at(0);
  if (!own) throw new Error("personalView: not this user's list");
  return {
    ...list,
    pinned: own.pinned,
    sortOrder: own.sortOrder,
    archivedAt: own.archivedAt,
    seenAt: own.seenAt,
    notify: own.notify,
    role: "member",
  };
}

/** How a person is called next to a list: their name, or their email. */
export function personLabel(person: { name: string | null; email: string }) {
  return person.name?.trim() || person.email;
}

/**
 * The same as `viewerId` may see it: emails only between the owner and
 * their people, as on the list's own people section.
 */
export function labelBetween(
  viewerId: string,
  ownerId: string,
  person: { id: string; name: string | null; email: string },
): string {
  return viewerId === ownerId || person.id === ownerId
    ? personLabel(person)
    : person.name?.trim() || "someone else";
}

type Listed = { sortOrder: number; createdAt: Date; archivedAt: Date | null };

/** Not archived, in the person's own order. */
export function activeLists<T extends Listed>(lists: readonly T[]): T[] {
  return lists
    .filter((list) => list.archivedAt === null)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    );
}

/** Archived, the latest first. */
export function archivedLists<T extends Listed>(lists: readonly T[]): T[] {
  return lists
    .filter((list) => list.archivedAt !== null)
    .sort((a, b) => b.archivedAt!.getTime() - a.archivedAt!.getTime());
}
