import type { ListChange } from "@/lib/telegram/checklist-messages";
import { labelBetween } from "./checklist-access";
import { isShopping, itemChange } from "./checklist-byline";

// sprint-27-tasks.md S27-05 — what a Telegram message about a shared list
// says, and when one may go (решение F). Pure.

/** After a message about a list, the next about it waits this long. */
export const NEWS_PAUSE_MS = 30 * 60_000;

/**
 * From when a person's changes are news: their last visit or last message,
 * whichever is later. null — no message now: off, archived, too soon, or
 * no visit to count from.
 */
export function newsSince(
  person: {
    notify: boolean;
    archivedAt: Date | null;
    seenAt: Date | null;
    notifiedAt: Date | null;
  },
  now: Date,
): Date | null {
  const { notify, archivedAt, seenAt, notifiedAt } = person;
  if (!notify || archivedAt || !seenAt) return null;
  if (notifiedAt && now.getTime() - notifiedAt.getTime() < NEWS_PAUSE_MS) {
    return null;
  }
  return notifiedAt && notifiedAt > seenAt ? notifiedAt : seenAt;
}

type Person = { id: string; name: string | null; email: string };
type NewsItem = Parameters<typeof itemChange>[0] & {
  text: string;
  priceCents: number | null;
  addedBy: Person | null;
  checkedBy: Person | null;
  editedBy: Person | null;
};

/**
 * What others did since then, as one line per person and kind: "Boris
 * added Candle, Book". The last thing done to an item is what counts.
 */
export function newsChanges(
  list: { userId: string; icon: string },
  items: readonly NewsItem[],
  viewerId: string,
  since: Date,
): ListChange[] {
  const lines = new Map<string, ListChange>();
  for (const item of items) {
    const change = itemChange(item, viewerId);
    if (!change || change.at <= since) continue;
    // They've ticked or changed it themselves since: they know of it.
    const own = [
      item.checkedById === viewerId ? item.checkedAt : null,
      item.editedById === viewerId ? item.editedAt : null,
    ];
    if (own.some((at) => at && at >= change.at)) continue;
    const person = {
      added: item.addedBy,
      checked: item.checkedBy,
      edited: item.editedBy,
    }[change.kind];
    if (!person) continue;
    const verb =
      change.kind !== "checked"
        ? change.kind
        : isShopping(item, list.icon)
          ? "bought"
          : "ticked off";
    const key = `${person.id} ${verb}`;
    const line = lines.get(key) ?? {
      who: labelBetween(viewerId, list.userId, person),
      verb,
      items: [],
    };
    line.items.push(item.text);
    lines.set(key, line);
  }
  return [...lines.values()];
}
