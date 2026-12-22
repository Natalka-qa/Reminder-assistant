"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  ExternalLink,
  GripVertical,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DatePopover } from "@/components/ui/date-calendar";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  addChecklistItemsAction,
  clearCheckedAction,
  deleteChecklistItemAction,
  moveChecklistItemAction,
  setChecklistItemCheckedAction,
  uncheckAllAction,
  updateChecklistItemAction,
  type ChecklistActionState,
} from "@/features/checklists/actions";
import {
  editorVersion,
  moveId,
  splitItems,
  type EditorItem,
} from "@/features/checklists/checklist-items";
import { NewsDot } from "@/components/checklists/news-dot";
import {
  useLiveList,
  type LiveList,
} from "@/components/checklists/use-live-list";
import { EVENTS_ICON, itemDateLabel } from "@/features/checklists/item-date";
import {
  checklistTotals,
  currencySymbol,
  formatMoney,
  normalizeUrl,
  parsePrice,
  totalsLabel,
  urlLabel,
} from "@/features/checklists/money";
import {
  CHECKLIST_ITEM_NOTE_MAX,
  CHECKLIST_ITEM_TEXT_MAX,
  CHECKLIST_ITEM_URL_MAX,
} from "@/lib/validation/checklist";

// sprint-25-tasks.md S25-02 — one list's items (решение 4): tick, add a
// line (Enter — the next one; a pasted list — all of it), tap to edit or
// delete, drag by the grip (Q2). Checked items sit below, struck through,
// with Uncheck all / Clear checked. Changes show at once; the server's
// items replace them when they arrive. sprint-27-tasks.md S27-04 — they may
// be someone else's changes too, so what's being typed or dragged stays. sprint-26-tasks.md S26-12 — a price on the right and a
// link button per item, the list's total and what's left under the items.
// 2026-11-27 (phone, Telegram) — the add row has its own price field; on a
// touch screen a row moves after holding its grip, so a swipe over the
// grips scrolls the page instead of dragging rows.

export type { EditorItem };

type ItemFields = {
  text: string;
  note: string;
  url: string;
  price: string;
  /** "YYYY-MM-DD"; "" — none. */
  date: string;
};

/** The server's order (orderItems): unchecked first, each by sortOrder. */
function sorted(items: EditorItem[]): EditorItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        Number(a.item.checked) - Number(b.item.checked) ||
        a.item.sortOrder - b.item.sortOrder ||
        a.index - b.index,
    )
    .map(({ item }) => item);
}

/** How long a finger holds a grip before its row lifts. */
const HOLD_MS = 280;
/** Moving further than this before then is a scroll, not a drag. */
const HOLD_SLOP_PX = 8;

type Hold = {
  timer: ReturnType<typeof setTimeout>;
  x: number;
  y: number;
};

type Drag = {
  id: string;
  from: number;
  to: number;
  startY: number;
  offset: number;
  /** Each unchecked row's middle and height when the drag began. */
  rows: { middle: number; height: number }[];
};

export function ChecklistEditor({
  checklistId,
  title,
  icon,
  currency,
  today,
  items: server,
  live,
}: {
  checklistId: string;
  title: string;
  icon: string;
  /** The user's local day, for the date fields' calendar. */
  today: string;
  currency: string;
  items: EditorItem[];
  /** S27-04 — null when the list isn't shared. */
  live: LiveList | null;
}) {
  const router = useRouter();
  const [items, setItems] = useState(server);
  /** The server's items last taken; null — take them again. */
  const [taken, setTaken] = useState<string | null>(() =>
    editorVersion(server),
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [draft, setDraft] = useState("");
  const [draftPrice, setDraftPrice] = useState("");
  const [draftDate, setDraftDate] = useState("");
  // S27-03 — an events list asks for a day where others ask for a price.
  const forEvents = icon === EVENTS_ICON;
  const [saving, startTransition] = useTransition();
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const draftRef = useRef<HTMLInputElement>(null);
  const hold = useRef<Hold | null>(null);
  const dragging = drag !== null;

  // S27-04 — not over a change still on its way, nor under a finger.
  const version = editorVersion(server);
  if (!saving && !dragging && taken !== version) {
    setTaken(version);
    setItems(server);
  }

  const newest = server.reduce<string | null>(
    (last, { news }) => (news && (!last || news.at > last) ? news.at : last),
    null,
  );
  const since = useLiveList(checklistId, live, newest);

  const editingGone =
    editingId !== null && !items.some((item) => item.id === editingId);
  useEffect(() => {
    if (editingGone) toast.info("That item is no longer on the list.");
  }, [editingGone]);

  // While a row is lifted the finger moves it, not the page.
  useEffect(() => {
    if (!dragging) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    window.addEventListener("touchmove", stop, { passive: false });
    return () => window.removeEventListener("touchmove", stop);
  }, [dragging]);

  useEffect(
    () => () => {
      if (hold.current) clearTimeout(hold.current.timer);
    },
    [],
  );

  const unchecked = items.filter((item) => !item.checked);
  const checked = items.filter((item) => item.checked);
  const totals = checklistTotals(items);
  // A link button on some rows: the others keep its room, so prices line up.
  const anyLink = items.some((item) => item.url);

  /** Shows `next` now, runs `action`; on an error says so and re-reads. */
  function apply(
    next: EditorItem[],
    action: () => Promise<ChecklistActionState>,
  ) {
    setItems(next);
    startTransition(async () => {
      const result = await action();
      // Whatever came of it, the server's items are the ones to show.
      setTaken(null);
      if (result.status === "error") {
        toast.error(result.message);
        router.refresh();
      }
    });
  }

  function toggle(item: EditorItem) {
    apply(
      sorted(
        items.map((value) =>
          value.id === item.id
            ? { ...value, checked: !value.checked, byline: null, news: null }
            : value,
        ),
      ),
      () => setChecklistItemCheckedAction(item.id, !item.checked),
    );
  }

  /** S27-06 — items added as links: names and prices from their pages. */
  async function lookUp(ids: string[]) {
    await Promise.all(
      ids.map(async (id) => {
        try {
          const response = await fetch(`/api/lists/items/${id}/link`, {
            method: "POST",
          });
          const { changed } = (await response.json()) as { changed?: boolean };
          if (changed) router.refresh();
        } catch {
          // The item keeps the name from its link.
        }
      }),
    );
  }

  /** `price` — the add row's own field ("" — none, or what the line has). */
  function add(text: string, price = "", date = "") {
    const parsed = splitItems(text);
    if (parsed.length === 0) return;
    if (price.trim()) {
      const priceCents = parsePrice(price);
      if (priceCents === null || Number.isNaN(priceCents)) {
        toast.error("Price like 49.99.");
        return;
      }
      if (parsed.length > 1) {
        toast.error("A price goes with one item — add them one by one.");
        return;
      }
      parsed[0] = { ...parsed[0], priceCents };
    }
    const end = Math.max(-1, ...items.map((value) => value.sortOrder)) + 1;
    const temp = parsed.map((value, index) => ({
      id: `new-${Date.now()}-${index}`,
      ...value,
      checked: false,
      sortOrder: end + index,
      date: date || null,
      byline: null,
      news: null,
    }));
    setDraft("");
    setDraftPrice("");
    setDraftDate("");
    // The next item is typed straight away, even after Enter in Price.
    draftRef.current?.focus();
    apply([...unchecked, ...temp, ...checked], async () => {
      const result = await addChecklistItemsAction(
        checklistId,
        text,
        price,
        date,
      );
      if (result.status === "success") void lookUp(result.links ?? []);
      return result;
    });
  }

  /**
   * The fields win; a price or link typed into the item's own text is
   * taken from there when its field is empty ("Lego €49").
   */
  function save(item: EditorItem, fields: ItemFields) {
    const [first] = splitItems(fields.text.replace(/\r?\n/gu, " "));
    if (!first) {
      setEditingId(null);
      return;
    }
    const price = fields.price.trim();
    const priceCents = price ? parsePrice(price) : first.priceCents;
    if (priceCents !== null && Number.isNaN(priceCents)) {
      toast.error("Price like 49.99.");
      return;
    }
    const url = fields.url.trim() ? normalizeUrl(fields.url) : first.url;
    if (url !== null && !URL.canParse(url)) {
      toast.error("That doesn't look like a link.");
      return;
    }
    const note = fields.note.trim() || first.note;
    setEditingId(null);
    apply(
      items.map((value) =>
        value.id === item.id
          ? {
              ...value,
              text: first.text,
              note,
              url,
              priceCents,
              date: fields.date || null,
            }
          : value,
      ),
      () =>
        updateChecklistItemAction(item.id, {
          text: first.text,
          note: note ?? "",
          url: url ?? "",
          price: priceCents === null ? "" : (priceCents / 100).toFixed(2),
          date: fields.date,
        }),
    );
  }

  function remove(item: EditorItem) {
    setEditingId(null);
    apply(
      items.filter((value) => value.id !== item.id),
      () => deleteChecklistItemAction(item.id),
    );
  }

  function moveTo(item: EditorItem, to: number) {
    const ids = moveId(
      unchecked.map((value) => value.id),
      item.id,
      to,
    );
    const byId = new Map(items.map((value) => [value.id, value]));
    apply(
      [
        ...ids.map((id, position) => ({
          ...byId.get(id)!,
          sortOrder: position,
        })),
        ...checked.map((value, index) => ({
          ...value,
          sortOrder: ids.length + index,
        })),
      ],
      () => moveChecklistItemAction(item.id, to),
    );
  }

  // --- Drag (Q2) ------------------------------------------------------------

  function clearHold() {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  }

  /** A mouse drags at once; a finger first holds the grip (HOLD_MS). */
  function pressGrip(event: React.PointerEvent, item: EditorItem) {
    if (item.id.startsWith("new-")) return;
    if (event.pointerType !== "touch") {
      startDrag(event.currentTarget, event.pointerId, event.clientY, item);
      return;
    }
    clearHold();
    const target = event.currentTarget;
    const { pointerId, clientX, clientY } = event;
    hold.current = {
      x: clientX,
      y: clientY,
      timer: setTimeout(() => {
        hold.current = null;
        navigator.vibrate?.(10);
        startDrag(target, pointerId, clientY, item);
      }, HOLD_MS),
    };
  }

  function moveGrip(event: React.PointerEvent) {
    const pending = hold.current;
    if (pending) {
      const moved = Math.hypot(
        event.clientX - pending.x,
        event.clientY - pending.y,
      );
      if (moved > HOLD_SLOP_PX) clearHold();
      return;
    }
    dragMove(event);
  }

  function startDrag(
    target: Element,
    pointerId: number,
    clientY: number,
    item: EditorItem,
  ) {
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // A touch is already held by its first target; nothing to capture.
    }
    const rows = unchecked.map((value) => {
      const rect = rowRefs.current.get(value.id)?.getBoundingClientRect();
      return rect
        ? { middle: rect.top + rect.height / 2, height: rect.height }
        : { middle: 0, height: 0 };
    });
    const from = unchecked.findIndex((value) => value.id === item.id);
    setDrag({
      id: item.id,
      from,
      to: from,
      startY: clientY,
      offset: 0,
      rows,
    });
  }

  function dragMove(event: React.PointerEvent) {
    if (!drag) return;
    const offset = event.clientY - drag.startY;
    const middle = drag.rows[drag.from].middle + offset;
    const to = drag.rows.filter(
      (row, index) => index !== drag.from && row.middle < middle,
    ).length;
    setDrag({ ...drag, offset, to });
  }

  function endDrag() {
    if (!drag) return;
    const item = unchecked[drag.from];
    const to = drag.to;
    setDrag(null);
    if (item && to !== drag.from) moveTo(item, to);
  }

  function shift(index: number): number {
    if (!drag || index === drag.from) return 0;
    const height = drag.rows[drag.from].height;
    if (drag.from < index && index <= drag.to) return -height;
    if (drag.to <= index && index < drag.from) return height;
    return 0;
  }

  // --- Rendering ------------------------------------------------------------

  function row(item: EditorItem, index: number) {
    const dragging = drag?.id === item.id;
    const isNew = item.news !== null && since !== null && item.news.at > since;
    const byline = isNew ? item.news!.label : item.byline;
    if (editingId === item.id) {
      return (
        <li
          key={item.id}
          className="border-border-soft border-b px-4 py-3 last:border-b-0"
        >
          <ItemEditor
            item={item}
            currency={currency}
            today={today}
            onSave={(fields) => save(item, fields)}
            onDelete={() => remove(item)}
            onCancel={() => setEditingId(null)}
          />
        </li>
      );
    }
    return (
      <li
        key={item.id}
        ref={(node) => {
          if (node) rowRefs.current.set(item.id, node);
          else rowRefs.current.delete(item.id);
        }}
        style={{
          transform: dragging
            ? `translateY(${drag.offset}px)`
            : `translateY(${item.checked ? 0 : shift(index)}px)`,
        }}
        className={cn(
          "border-border-soft bg-surface relative flex items-center gap-3 border-b px-4 last:border-b-0",
          dragging
            ? "z-10 shadow-lg"
            : drag && "transition-transform duration-(--dur-2)",
        )}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={item.checked}
          aria-label={item.text}
          onClick={() => toggle(item)}
          className={cn(
            "relative flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors after:absolute after:-inset-3",
            item.checked
              ? "border-accent-line bg-burgundy-tint text-accent-text"
              : "border-border-medium hover:border-accent-line text-transparent",
          )}
        >
          <Check
            aria-hidden
            className={cn("size-3", item.checked && "check-draw")}
            strokeWidth={2.6}
          />
        </button>
        <button
          type="button"
          onClick={() => setEditingId(item.id)}
          className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
          aria-label={`Edit ${item.text}`}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className={cn(
                "text-[15.5px] leading-[1.35] [overflow-wrap:anywhere] line-through decoration-transparent transition-[text-decoration-color] duration-(--dur-2)",
                item.checked
                  ? "text-text-secondary decoration-tasks-done-strike"
                  : "text-text-primary",
              )}
            >
              {item.text}
              {isNew && <NewsDot className="ml-1.5" />}
            </span>
            {(item.date || item.note) && (
              <span className="text-tasks-meta text-[13px] [overflow-wrap:anywhere]">
                {[item.date && itemDateLabel(item.date, today), item.note]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
            {byline && (
              <span className="text-text-tertiary text-[12.5px] [overflow-wrap:anywhere]">
                {byline}
              </span>
            )}
          </span>
          {item.priceCents !== null && (
            <span
              className={cn(
                "shrink-0 text-[14px] tabular-nums",
                item.checked ? "text-text-tertiary" : "text-text-secondary",
              )}
            >
              {formatMoney(item.priceCents, currency)}
            </span>
          )}
        </button>
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${item.text} — ${urlLabel(item.url)}`}
            title={urlLabel(item.url)}
            className="text-accent-text -mx-1.5 flex size-11 shrink-0 items-center justify-center"
          >
            <ExternalLink aria-hidden className="size-4" strokeWidth={1.8} />
          </a>
        ) : (
          anyLink && <span aria-hidden className="-mx-1.5 size-11 shrink-0" />
        )}
        {!item.checked && unchecked.length > 1 && (
          <button
            type="button"
            aria-label={`Move ${item.text} — hold and drag, or use the arrow keys`}
            onPointerDown={(event) => pressGrip(event, item)}
            onPointerMove={moveGrip}
            onPointerUp={() => {
              clearHold();
              endDrag();
            }}
            onPointerCancel={() => {
              clearHold();
              setDrag(null);
            }}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp" && index > 0) {
                event.preventDefault();
                moveTo(item, index - 1);
              } else if (
                event.key === "ArrowDown" &&
                index < unchecked.length - 1
              ) {
                event.preventDefault();
                moveTo(item, index + 1);
              }
            }}
            className="text-text-tertiary -mr-2 flex size-11 shrink-0 cursor-grab touch-pan-y items-center justify-center select-none [-webkit-touch-callout:none] active:cursor-grabbing"
          >
            <GripVertical aria-hidden className="size-4" strokeWidth={1.8} />
          </button>
        )}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-surface border-border overflow-hidden rounded-[18px] border">
        <ul aria-label={`${title}, to do`}>
          {unchecked.map((item, index) => row(item, index))}
        </ul>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            add(draft, draftPrice, draftDate);
          }}
          className={cn(
            "flex flex-wrap items-center gap-x-3 px-4",
            unchecked.length > 0 && "border-border-soft border-t",
          )}
        >
          <span
            aria-hidden
            className="border-border-medium size-[22px] shrink-0 rounded-full border-[1.5px] border-dashed"
          />
          <input
            ref={draftRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => {
              // After the keyboard is up, so the row isn't left under it.
              const field = event.currentTarget;
              setTimeout(() => field.scrollIntoView({ block: "center" }), 350);
            }}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text");
              if (/\r?\n/u.test(text.trim())) {
                event.preventDefault();
                add(text);
              }
            }}
            enterKeyHint="next"
            maxLength={CHECKLIST_ITEM_TEXT_MAX * 4}
            placeholder={
              unchecked.length === 0 ? "Add the first item" : "Add item"
            }
            aria-label={`Add to ${title}`}
            className="placeholder:text-placeholder-text min-h-[52px] min-w-0 flex-1 bg-transparent text-[15.5px] outline-none"
          />
          {!forEvents && (draft.trim() || draftPrice) && (
            <div className="relative w-[84px] shrink-0">
              <span
                aria-hidden
                className="text-tasks-meta pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm"
              >
                {currencySymbol(currency)}
              </span>
              <input
                value={draftPrice}
                onChange={(event) => setDraftPrice(event.target.value)}
                inputMode="decimal"
                enterKeyHint="next"
                autoComplete="off"
                maxLength={12}
                placeholder="Price"
                aria-label={`Price, ${currency}`}
                className="border-border-soft placeholder:text-placeholder-text focus:border-accent-line h-9 w-full rounded-[10px] border bg-transparent pr-2 pl-7 text-[15px] tabular-nums outline-none"
              />
            </div>
          )}
          {draft.trim() && (
            <button
              type="submit"
              className="text-accent-text min-h-11 shrink-0 px-1 text-sm font-semibold"
            >
              Add
            </button>
          )}
          {/* On its own line: beside the name it would leave it no room. */}
          {forEvents && (draft.trim() || draftDate) && (
            <div className="-mt-1 basis-full pb-3 pl-[34px]">
              <DateField
                value={draftDate}
                today={today}
                onChange={setDraftDate}
                className="h-9 rounded-[10px] px-2.5 text-[15px]"
              />
            </div>
          )}
        </form>
      </div>
      {totals && (
        <p className="text-tasks-meta -mt-3 text-right text-sm tabular-nums">
          {totalsLabel(totals, currency)}
        </p>
      )}
      {unchecked.length === 0 && checked.length === 0 && (
        <p className="text-tasks-meta -mt-3 text-sm">
          {forEvents ? (
            <>
              Type an event and press Enter for the next one; its day has its
              own field. “Concert — row 5” adds a note; a pasted list adds every
              line.
            </>
          ) : (
            <>
              Type an item and press Enter for the next one; a price has its own
              field next to it. “Milk — 2 l” adds a note, “Lego{" "}
              {currencySymbol(currency)}49 https://…” a price and a link; a link
              alone gets its name from the page; a pasted list adds every line.
            </>
          )}
        </p>
      )}

      {checked.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Checked">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-tasks-meta text-sm">
              Checked · {checked.length}
            </h2>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() =>
                  apply(
                    sorted(
                      items.map((item) => ({
                        ...item,
                        checked: false,
                        byline: null,
                        news: null,
                      })),
                    ),
                    () => uncheckAllAction(checklistId),
                  )
                }
                className="text-accent-text min-h-11 px-3 text-sm font-semibold"
              >
                Uncheck all
              </button>
              <AlertDialog>
                <AlertDialogTrigger
                  render={
                    <button
                      type="button"
                      className="text-overdue-ink min-h-11 px-3 text-sm font-semibold"
                    />
                  }
                >
                  Clear checked
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Delete {checked.length} checked{" "}
                      {checked.length === 1 ? "item" : "items"}?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      They leave the list. To use them again, uncheck them
                      instead.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() =>
                        apply(unchecked, () => clearCheckedAction(checklistId))
                      }
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          <ul
            aria-label={`${title}, checked`}
            className="bg-surface border-border overflow-hidden rounded-[18px] border"
          >
            {checked.map((item, index) => row(item, index))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** S27-03 — a day as text, opening the app's calendar; × clears it. */
function DateField({
  value,
  today,
  onChange,
  className,
}: {
  value: string;
  today: string;
  onChange: (date: string) => void;
  className?: string;
}) {
  const label = value ? itemDateLabel(value, today) : "Date";
  return (
    <div className="flex shrink-0 items-center gap-1">
      <div
        className={cn(
          "border-input dark:bg-input/30 has-[button:focus-visible]:border-accent-line relative flex items-center gap-2 border whitespace-nowrap",
          value ? "text-text-primary" : "text-placeholder-text",
          className,
        )}
      >
        <CalendarDays aria-hidden className="size-4" strokeWidth={1.8} />
        <span aria-hidden>{label}</span>
        <DatePopover
          value={value || today}
          today={today}
          ariaLabel={value ? `Date: ${label}. Change date` : "Set a date"}
          onChange={onChange}
        />
      </div>
      {value && (
        <button
          type="button"
          aria-label="Clear the date"
          onClick={() => onChange("")}
          className="text-text-tertiary relative flex size-7 items-center justify-center after:absolute after:-inset-2"
        >
          <X aria-hidden className="size-4" strokeWidth={1.8} />
        </button>
      )}
    </div>
  );
}

/** An item as its fields show it. */
function itemFields(item: EditorItem): ItemFields {
  const { text, note, url, priceCents, date } = item;
  return {
    text,
    note: note ?? "",
    url: url ?? "",
    price:
      priceCents === null
        ? ""
        : (priceCents / 100).toFixed(priceCents % 100 ? 2 : 0),
    date: date ?? "",
  };
}

function ItemEditor({
  item,
  currency,
  today,
  onSave,
  onDelete,
  onCancel,
}: {
  item: EditorItem;
  currency: string;
  today: string;
  onSave: (fields: ItemFields) => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const [opened] = useState(() => itemFields(item));
  const [text, setText] = useState(opened.text);
  const [note, setNote] = useState(opened.note);
  const [date, setDate] = useState(opened.date);
  const [url, setUrl] = useState(opened.url);
  const [price, setPrice] = useState(opened.price);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // S27-04 — a field left alone keeps what someone else made of it
        // meanwhile.
        const typed = { text, note, url, price, date };
        const current = itemFields(item);
        const keep = (key: keyof ItemFields) =>
          typed[key] === opened[key] ? current[key] : typed[key];
        onSave({
          text: keep("text"),
          note: keep("note"),
          url: keep("url"),
          price: keep("price"),
          date: keep("date"),
        });
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
      className="flex flex-col gap-2.5"
    >
      <Input
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={CHECKLIST_ITEM_TEXT_MAX}
        aria-label="Item"
        autoFocus
        required
      />
      <Input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={CHECKLIST_ITEM_NOTE_MAX}
        placeholder="Note — 2 l, 3×12…"
        aria-label="Note"
      />
      <DateField
        value={date}
        today={today}
        onChange={setDate}
        className="h-[50px] rounded-md px-4 text-base md:text-sm"
      />
      <div className="flex gap-2.5">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          maxLength={CHECKLIST_ITEM_URL_MAX}
          // Not type="url": the browser would refuse "amazon.es/…".
          inputMode="url"
          autoComplete="off"
          placeholder="Link — https://…"
          aria-label="Link"
          className="min-w-0 flex-1"
        />
        <div className="relative w-28 shrink-0">
          <span
            aria-hidden
            className="text-tasks-meta pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm"
          >
            {currencySymbol(currency)}
          </span>
          <Input
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            placeholder="Price"
            aria-label={`Price, ${currency}`}
            className="pl-8 tabular-nums"
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" className="h-10 px-4">
          Save
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-10 px-3"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-overdue-ink ml-auto h-10 px-3"
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
    </form>
  );
}
