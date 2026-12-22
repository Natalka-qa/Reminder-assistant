// sprint-27-tasks.md S27-03 — who added an item and who bought or did it:
// "Added by Boris", "Bought by you · Dec 22". Only on a shared list, where
// there's someone to tell apart.

export type ItemPerson = { id: string; label: string };

/** Lists for the shop: a ticked item there is bought, elsewhere done. */
const SHOPPING_ICONS: readonly string[] = ["🛒", "🎁", "✨", "💊"];

export function isShopping(
  item: { priceCents: number | null },
  icon: string,
): boolean {
  return item.priceCents !== null || SHOPPING_ICONS.includes(icon);
}

type Context = { viewerId: string; timezone: string; icon: string };

type Checked = {
  priceCents: number | null;
  checkedBy: ItemPerson | null;
  checkedAt: Date | null;
};

/** "Bought by you · Dec 22"; null — ticked before lists knew who did it. */
function checkedByline(item: Checked, context: Context): string | null {
  const { viewerId, timezone, icon } = context;
  if (!item.checkedBy) return null;
  const verb = isShopping(item, icon) ? "Bought" : "Done";
  const who = item.checkedBy.id === viewerId ? "you" : item.checkedBy.label;
  const day =
    item.checkedAt &&
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
    }).format(item.checkedAt);
  return [`${verb} by ${who}`, day].filter(Boolean).join(" · ");
}

export function itemByline(
  item: Checked & { checked: boolean; addedBy: ItemPerson | null },
  context: Context,
): string | null {
  if (item.checked) return checkedByline(item, context);
  // One's own needn't be said on every row.
  if (!item.addedBy || item.addedBy.id === context.viewerId) return null;
  return `Added by ${item.addedBy.label}`;
}

type Marks = {
  createdAt: Date;
  addedById: string | null;
  checkedAt: Date | null;
  checkedById: string | null;
  editedAt: Date | null;
  editedById: string | null;
};

/** S27-04 — the last thing someone else did to an item; null — nothing. */
export function itemChange(
  item: Marks,
  viewerId: string,
): { kind: "added" | "checked" | "edited"; at: Date } | null {
  const changes = [
    { kind: "added" as const, at: item.createdAt, by: item.addedById },
    { kind: "edited" as const, at: item.editedAt, by: item.editedById },
    { kind: "checked" as const, at: item.checkedAt, by: item.checkedById },
  ].flatMap(({ kind, at, by }) =>
    at && by && by !== viewerId ? [{ kind, at }] : [],
  );
  return changes.reduce<(typeof changes)[number] | null>(
    (last, change) => (last && last.at > change.at ? last : change),
    null,
  );
}

/** A list with something new from others: a dot on Lists and Home. */
export function hasNews(
  items: readonly Marks[],
  viewerId: string,
  seenAt: Date | null,
): boolean {
  if (!seenAt) return false;
  return items.some((item) => {
    const change = itemChange(item, viewerId);
    return change !== null && change.at > seenAt;
  });
}

/** The same for one item, with what to say while it's new. */
export function itemNews(
  item: Checked & {
    createdAt: Date;
    addedBy: ItemPerson | null;
    editedAt: Date | null;
    editedBy: ItemPerson | null;
  },
  context: Context,
): { at: string; label: string } | null {
  const change = itemChange(
    {
      ...item,
      addedById: item.addedBy?.id ?? null,
      checkedById: item.checkedBy?.id ?? null,
      editedById: item.editedBy?.id ?? null,
    },
    context.viewerId,
  );
  if (!change) return null;
  const label =
    change.kind === "checked"
      ? checkedByline(item, context)!
      : change.kind === "edited"
        ? `Edited by ${item.editedBy!.label}`
        : `Added by ${item.addedBy!.label}`;
  return { at: change.at.toISOString(), label };
}
