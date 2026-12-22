import "server-only";
import type { z } from "zod";
import { runInTransaction, type Tx } from "@/lib/db/transaction";
import {
  CHECKLIST_ITEMS_MAX,
  checklistInputSchema,
  checklistItemInputSchema,
  itemDateSchema,
} from "@/lib/validation/checklist";
import { checklistRepository } from "./checklist.repository";
import {
  ChecklistFullError,
  ChecklistNotFoundError,
  ChecklistOwnerOnlyError,
  InvalidChecklistError,
} from "./checklist.errors";
import {
  activeLists,
  archivedLists,
  labelBetween,
  personalView,
  personLabel,
} from "./checklist-access";
import { hasNews } from "./checklist-byline";
import {
  checklistProgress,
  moveId,
  orderItems,
  splitItems,
} from "./checklist-items";
import { findTemplate } from "./checklist-templates";
import { nameFromUrl } from "./link-name";
import { PRICE_MAX_CENTS, parsePrice } from "./money";

/** S27-06 — looked up per add; a longer paste keeps the links' names. */
const LINKS_PER_ADD = 5;

// sprint-25-tasks.md S25-01 — lists for one user. Every method checks the
// list (or the item's list) is open to `userId`: their own, or shared with
// them (sprint-27-tasks.md S27-01). Items are everyone's;
// `owned` guards what only the owner may do.

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new InvalidChecklistError(issue.message, String(issue.path[0] ?? ""));
  }
  return parsed.data;
}

/** The list as this user sees it; not theirs to open — not found. */
async function accessible(userId: string, checklistId: string, tx?: Tx) {
  const row = await checklistRepository.findAccessibleOne(
    userId,
    checklistId,
    tx,
  );
  if (!row) throw new ChecklistNotFoundError();
  return personalView(userId, row);
}

async function owned(userId: string, checklistId: string) {
  const checklist = await accessible(userId, checklistId);
  if (checklist.role !== "owner") throw new ChecklistOwnerOnlyError();
  return checklist;
}

async function accessibleItem(userId: string, itemId: string) {
  const item = await checklistRepository.findAccessibleItem(userId, itemId);
  if (!item) throw new ChecklistNotFoundError();
  return item;
}

/** Runs a change to a list and marks the list changed, together. */
function changing(checklistId: string, change: (tx: Tx) => Promise<unknown>) {
  return runInTransaction(async (tx) => {
    await change(tx);
    await checklistRepository.touch(checklistId, tx);
  });
}

/** Every list open to the user, as they see it, with "3/8". */
async function allLists(userId: string, tx?: Tx) {
  const rows = await checklistRepository.findAccessible(userId, tx);
  return rows.map(({ items, user, _count, ...row }) => {
    const list = personalView(userId, row);
    return {
      ...list,
      progress: checklistProgress(items),
      // S27-04 — others changed something since this person's last visit.
      news:
        (list.role === "member" || _count.members > 0) &&
        hasNews(items, userId, list.seenAt),
      // S27-02 — "From Natalia" / "Shared"; null — only the user's.
      sharing:
        list.role === "member"
          ? `From ${personLabel(user)}`
          : _count.members > 0
            ? "Shared"
            : null,
    };
  });
}

export const checklistService = {
  // --- Reading ------------------------------------------------------------

  /** The Lists screen: active lists with "3/8". */
  async getAll(userId: string) {
    return activeLists(await allLists(userId));
  },

  /**
   * S25-05 — what a task's form offers: the active lists, plus the one
   * already linked if it's archived, so saving doesn't drop it.
   */
  async getOptions(userId: string, linkedId?: string | null) {
    const all = await allLists(userId);
    const linked = archivedLists(all).filter((list) => list.id === linkedId);
    return [...activeLists(all), ...linked].map(({ id, title, icon }) => ({
      id,
      title,
      icon,
    }));
  },

  /** решение 3 — the pinned ones, as rows on Home. */
  async getPinned(userId: string) {
    return (await checklistService.getAll(userId)).filter(
      (checklist) => checklist.pinned,
    );
  },

  async getArchived(userId: string) {
    return archivedLists(await allLists(userId));
  },

  /** One list, items unchecked first (решение 4); null — not found. */
  async getOne(userId: string, checklistId: string) {
    const row = await checklistRepository.findAccessibleWithItems(
      userId,
      checklistId,
    );
    if (!row) return null;
    const { _count, ...own } = row;
    const person = (
      user: { id: string; name: string | null; email: string } | null,
    ) =>
      user && {
        id: user.id,
        label: labelBetween(userId, row.userId, user),
      };
    return {
      ...personalView(userId, own),
      /** Others have it too — items say who added and ticked them. */
      shared: _count.members > 0,
      items: orderItems(row.items).map((item) => ({
        ...item,
        addedBy: person(item.addedBy),
        checkedBy: person(item.checkedBy),
        editedBy: person(item.editedBy),
      })),
      progress: checklistProgress(row.items),
    };
  },

  /** S27-04 — when it last changed; null — not (or no longer) theirs. */
  async getChangedAt(userId: string, checklistId: string) {
    const row = await checklistRepository.findAccessibleOne(
      userId,
      checklistId,
    );
    return row?.changedAt ?? null;
  },

  /** Seen up to the version on the person's screen; never back. */
  async markSeen(userId: string, checklistId: string, version: Date) {
    const list = await accessible(userId, checklistId);
    const seenAt = version < list.changedAt ? version : list.changedAt;
    if (list.seenAt && list.seenAt >= seenAt) return;
    await checklistRepository.setPersonal(userId, list, { seenAt });
  },

  // --- Lists --------------------------------------------------------------

  /** A new list, from a template's starter items if `templateKey` is one. */
  async create(userId: string, raw: unknown, templateKey?: string) {
    const input = parse(checklistInputSchema, raw);
    const template = templateKey ? findTemplate(templateKey) : undefined;
    return runInTransaction(async (tx) => {
      const checklist = await checklistRepository.create(
        userId,
        input,
        await checklistRepository.nextSortOrder(userId, tx),
        tx,
      );
      if (template && template.items.length > 0) {
        await checklistRepository.createItems(
          checklist.id,
          userId,
          template.items.map((value, index) => ({
            text: value.text,
            note: value.note ?? null,
            url: null,
            priceCents: null,
            date: null,
            sortOrder: index,
          })),
          tx,
        );
      }
      return checklist;
    });
  },

  async update(userId: string, checklistId: string, raw: unknown) {
    const input = parse(checklistInputSchema, raw);
    await owned(userId, checklistId);
    await changing(checklistId, (tx) =>
      checklistRepository.update(checklistId, input, tx),
    );
  },

  async setPinned(userId: string, checklistId: string, pinned: boolean) {
    const list = await accessible(userId, checklistId);
    await checklistRepository.setPersonal(userId, list, { pinned });
  },

  /** S27-05 — this person's Telegram messages about the list. */
  async setNotify(userId: string, checklistId: string, notify: boolean) {
    const list = await accessible(userId, checklistId);
    await checklistRepository.setPersonal(userId, list, { notify });
  },

  /** One place up or down among the active lists; at the end — nothing. */
  async move(userId: string, checklistId: string, direction: "up" | "down") {
    await runInTransaction(async (tx) => {
      const list = activeLists(await allLists(userId, tx));
      const index = list.findIndex((value) => value.id === checklistId);
      if (index < 0) throw new ChecklistNotFoundError();
      const other = direction === "up" ? index - 1 : index + 1;
      if (other < 0 || other >= list.length) return;
      const order = [...list];
      [order[index], order[other]] = [order[other], order[index]];
      for (const [sortOrder, value] of order.entries()) {
        await checklistRepository.setPersonal(userId, value, { sortOrder }, tx);
      }
    });
  },

  /** Off this user's lists only; the others keep theirs. */
  async archive(userId: string, checklistId: string, now: Date) {
    const list = await accessible(userId, checklistId);
    await checklistRepository.setPersonal(userId, list, { archivedAt: now });
  },

  /** Back on the list, at the end. */
  async unarchive(userId: string, checklistId: string) {
    await runInTransaction(async (tx) => {
      const list = await accessible(userId, checklistId, tx);
      const sortOrder = await checklistRepository.nextSortOrder(userId, tx);
      await checklistRepository.setPersonal(
        userId,
        list,
        { archivedAt: null, sortOrder },
        tx,
      );
    });
  },

  /** Its items go with it; a linked task stays, unlinked. */
  async delete(userId: string, checklistId: string) {
    await owned(userId, checklistId);
    await checklistRepository.delete(checklistId);
  },

  // --- Items --------------------------------------------------------------

  /**
   * Typed or pasted text, or a bot message → items at the end of the list
   * (Q3). Returns how many were added; 0 — nothing to add.
   * 2026-11-27 — `price`, as typed in the add row's own field, goes with a
   * single item (it wins over one typed into the line); "" — none.
   * S27-03 — `date`, the add row's day, goes with every item added.
   * S27-06 — `links`: the items that are a link alone, to look up.
   */
  async addItems(
    userId: string,
    checklistId: string,
    raw: string,
    price = "",
    rawDate = "",
  ) {
    await accessible(userId, checklistId);
    const items = splitItems(raw);
    const date = parse(itemDateSchema, rawDate);
    if (items.length === 0) return { added: 0, links: [] };
    if (price.trim()) {
      const priceCents = parsePrice(price);
      if (
        priceCents === null ||
        Number.isNaN(priceCents) ||
        priceCents > PRICE_MAX_CENTS
      ) {
        throw new InvalidChecklistError("Price like 49.99.", "price");
      }
      if (items.length > 1) {
        throw new InvalidChecklistError(
          "A price goes with one item — add them one by one.",
          "price",
        );
      }
      items[0] = { ...items[0], priceCents };
    }
    return runInTransaction(async (tx) => {
      const count = await checklistRepository.countItems(checklistId, tx);
      if (count + items.length > CHECKLIST_ITEMS_MAX) {
        throw new ChecklistFullError(CHECKLIST_ITEMS_MAX);
      }
      const start = await checklistRepository.nextItemSortOrder(
        checklistId,
        tx,
      );
      const created = await checklistRepository.createItems(
        checklistId,
        userId,
        items.map((value, index) => ({
          ...value,
          date,
          sortOrder: start + index,
        })),
        tx,
      );
      await checklistRepository.touch(checklistId, tx);
      return {
        added: items.length,
        links: created
          .filter((item) => item.url && item.text === nameFromUrl(item.url))
          .slice(0, LINKS_PER_ADD)
          .map((item) => item.id),
      };
    });
  },

  async updateItem(userId: string, itemId: string, raw: unknown) {
    const input = parse(checklistItemInputSchema, raw);
    const item = await accessibleItem(userId, itemId);
    const same = Object.entries(input).every(
      ([key, value]) => item[key as keyof typeof input] === value,
    );
    if (!same) {
      await changing(item.checklistId, (tx) =>
        checklistRepository.updateItem(item.id, userId, input, new Date(), tx),
      );
    }
    return item.checklistId;
  },

  async setItemChecked(userId: string, itemId: string, checked: boolean) {
    const item = await accessibleItem(userId, itemId);
    await runInTransaction(async (tx) => {
      await checklistRepository.setItemChecked(
        item.id,
        userId,
        checked,
        new Date(),
        tx,
      );
      await checklistRepository.touch(item.checklistId, tx);
    });
    return item.checklistId;
  },

  /** Flips it — a bot button, which doesn't know the current mark. */
  async toggleItem(userId: string, itemId: string) {
    const item = await accessibleItem(userId, itemId);
    await checklistService.setItemChecked(userId, itemId, !item.checked);
    return { checklistId: item.checklistId, checked: !item.checked };
  },

  async deleteItem(userId: string, itemId: string) {
    const item = await accessibleItem(userId, itemId);
    await changing(item.checklistId, (tx) =>
      checklistRepository.deleteItem(item.id, tx),
    );
    return item.checklistId;
  },

  /**
   * A drag (Q2): the item lands at `toIndex` among the list's unchecked
   * items — checked ones are below them and keep their own order.
   */
  async moveItem(userId: string, itemId: string, toIndex: number) {
    const item = await accessibleItem(userId, itemId);
    await runInTransaction(async (tx) => {
      const row = await checklistRepository.findAccessibleWithItems(
        userId,
        item.checklistId,
        tx,
      );
      if (!row) throw new ChecklistNotFoundError();
      const ordered = orderItems(row.items);
      const group = ordered.filter((value) => value.checked === item.checked);
      const others = ordered.filter((value) => value.checked !== item.checked);
      const moved = moveId(
        group.map((value) => value.id),
        item.id,
        toIndex,
      );
      // The whole list renumbered, unchecked first: "Uncheck all" then
      // keeps the order the user dragged into.
      const order = item.checked
        ? [...others.map((value) => value.id), ...moved]
        : [...moved, ...others.map((value) => value.id)];
      for (const [position, id] of order.entries()) {
        await checklistRepository.setItemSortOrder(id, position, tx);
      }
      await checklistRepository.touch(item.checklistId, tx);
    });
    return item.checklistId;
  },

  /** "Uncheck all" — a workout or packing list done again (решение 4). */
  async uncheckAll(userId: string, checklistId: string) {
    await accessible(userId, checklistId);
    await changing(checklistId, (tx) =>
      checklistRepository.uncheckAll(checklistId, tx),
    );
  },

  /** "Clear checked" — bought groceries gone (решение 4). */
  async clearChecked(userId: string, checklistId: string) {
    await accessible(userId, checklistId);
    await changing(checklistId, (tx) =>
      checklistRepository.deleteChecked(checklistId, tx),
    );
  },
};
