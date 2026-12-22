import "server-only";
import { zonedNow } from "@/lib/date";
import { itemByline, itemNews } from "./checklist-byline";
import { editorItems } from "./checklist-items";
import type { checklistService } from "./checklist.service";

// sprint-27-tasks.md S27-04 — a list as ChecklistEditor takes it: the same
// on the list's own page and on a task's.

type List = NonNullable<Awaited<ReturnType<typeof checklistService.getOne>>>;

export function editorProps(
  list: List,
  user: { id: string; timezone: string },
) {
  const context = {
    viewerId: user.id,
    timezone: user.timezone,
    icon: list.icon,
  };
  return {
    checklistId: list.id,
    title: list.title,
    icon: list.icon,
    currency: list.currency,
    today: zonedNow(user.timezone).toISODate()!,
    items: editorItems(
      list.items,
      list.shared
        ? (item) => ({
            byline: itemByline(item, context),
            news: itemNews(item, context),
          })
        : undefined,
    ),
    live: list.shared
      ? {
          version: list.changedAt.toISOString(),
          seenAt: list.seenAt?.toISOString() ?? null,
        }
      : null,
  };
}
