import { itemDateLabel } from "./item-date";
import { checklistTotals, formatMoney, totalsLabel } from "./money";

// A list as plain text — for Notes, a message, a friend. Pasted back into
// any list (splitItems), its ☐ / ✓ lines come back as items; the title and
// the total line are left out.

/** What starts an item line: still to do, done. */
export const SHARE_OPEN = "☐";
export const SHARE_DONE = "✓";

type ShareItem = {
  text: string;
  note: string | null;
  url: string | null;
  priceCents: number | null;
  checked: boolean;
  date?: string | null;
};

/** "☐ Lego — red — €49.99 https://…": the items in the order given. */
export function shareItemLine(item: ShareItem, currency: string): string {
  const body = [item.text, item.date && itemDateLabel(item.date), item.note]
    .filter(Boolean)
    .join(" — ");
  const extras = [
    item.priceCents === null ? null : formatMoney(item.priceCents, currency),
    item.url,
  ]
    .filter(Boolean)
    .join(" ");
  const mark = item.checked ? SHARE_DONE : SHARE_OPEN;
  return `${mark} ${extras ? `${body} — ${extras}` : body}`;
}

/**
 * The whole list: "🛒 Groceries", its items (pass them ordered: unchecked
 * first) and, when some have prices, the total.
 */
export function checklistShareText(list: {
  title: string;
  icon: string;
  currency: string;
  items: readonly ShareItem[];
}): string {
  const lines = [`${list.icon} ${list.title}`.trim()];
  lines.push(...list.items.map((item) => shareItemLine(item, list.currency)));
  const totals = checklistTotals(list.items);
  if (totals) lines.push("", totalsLabel(totals, list.currency));
  return lines.join("\n");
}
