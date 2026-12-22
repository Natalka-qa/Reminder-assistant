import "server-only";
import { runInTransaction } from "@/lib/db/transaction";
import { fetchPublicPage } from "@/lib/http/fetch-public-page";
import { checklistRepository } from "./checklist.repository";
import { nameFromUrl } from "./link-name";
import { readLinkPage } from "./link-page";

// sprint-27-tasks.md S27-06 — an item added as a link alone: its name, and
// its price in the list's currency, from the shop's page if it lets us.

type Item = NonNullable<
  Awaited<ReturnType<typeof checklistRepository.findAccessibleItem>>
>;

export const checklistLinkService = {
  /** The item's list and whether the item changed; null — not theirs. */
  async fill(userId: string, itemId: string) {
    const item = await checklistRepository.findAccessibleItem(userId, itemId);
    if (!item) return null;
    return {
      checklistId: item.checklistId,
      changed: await fillItem(userId, item),
    };
  },
};

/**
 * Nothing is done to an item someone has already renamed: the name still
 * being the link's own says it's untouched.
 */
async function fillItem(userId: string, item: Item): Promise<boolean> {
  if (!item.url || item.text !== nameFromUrl(item.url)) return false;
  const page = await fetchPublicPage(item.url);
  if (!page) return false;
  const { name, price } = readLinkPage(page.html, item.url, page.url);
  const list = await checklistRepository.findAccessibleOne(
    userId,
    item.checklistId,
  );
  if (!list) return false;
  const priceCents =
    item.priceCents === null && price?.currency === list.currency
      ? price.cents
      : item.priceCents;
  const text = name ?? item.text;
  if (text === item.text && priceCents === item.priceCents) return false;
  return runInTransaction(async (tx) => {
    const changed = await checklistRepository.fillFromLink(
      item,
      { text, priceCents },
      tx,
    );
    if (changed) await checklistRepository.touch(item.checklistId, tx);
    return changed;
  });
}
