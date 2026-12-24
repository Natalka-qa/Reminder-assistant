import { formatDuration } from "@/lib/format";
import { buttonData } from "./button-data";

// sprint-15-tasks.md S15-02 — everything the bot says, as plain text (no
// parse_mode, same as buildReminderTelegramMessage, so nothing needs
// escaping). Pure: dates and times arrive already formatted in the user's
// zone, so this module has no Luxon and no clock.

// 2026-10-08 — Bot API `style`: green for doing it, blue for the main
// other choice, red for taking something away; older apps ignore it.
export type ButtonStyle = "success" | "primary" | "danger";

export type InlineButton =
  | { text: string; callback_data: string; style?: ButtonStyle }
  // Opens the task in the app (п.12) — no round trip through the webhook.
  | { text: string; url: string }
  // The same, inside Telegram as the Mini App (sprint-16-tasks.md S16-06).
  | { text: string; web_app: { url: string } }
  // 2026-11-17 — Bot API 10.3: a grey button that does nothing — what
  // was done ("✓ Done") in place of the buttons that did it.
  | { text: string; disabled: Record<string, never> };

export type InlineKeyboard = { inline_keyboard: InlineButton[][] };

export type ReplyKeyboard = {
  keyboard: { text: string }[][];
  resize_keyboard: true;
  is_persistent: true;
};

/** sprint-25-tasks.md Q1 — "Send items for …": the answer is a reply. */
export type ForceReply = {
  force_reply: true;
  input_field_placeholder?: string;
};

export type DayItemStatus = "open" | "done" | "partial" | "skipped";

export type DayItem = {
  /** "18:00", or null for a flexible task with no time of its own. */
  time: string | null;
  title: string;
  durationMinutes: number;
  status: DayItemStatus;
};

/**
 * 2026-10-08 — the day's messages (/today, /next, the morning summary, the
 * evening check-in, reminders) are sent as HTML: bold headings, crossed-out
 * done tasks, the habits in a folding quote. Anything the user typed goes
 * through escapeHtml.
 */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const CLOCKS = [
  "🕛",
  "🕐",
  "🕑",
  "🕒",
  "🕓",
  "🕔",
  "🕕",
  "🕖",
  "🕗",
  "🕘",
  "🕙",
  "🕚",
];

/** The clock face for "18:30" (🕕); a sparkle for no time. */
function clockFor(time: string | null): string {
  if (!time) return "✨";
  return CLOCKS[Number(time.slice(0, 2)) % 12];
}

function dayLine(item: DayItem): string {
  const duration =
    item.durationMinutes > 0
      ? ` · ${formatDuration(item.durationMinutes)}`
      : "";
  const when = item.time ?? "Anytime";
  const title = escapeHtml(item.title);
  switch (item.status) {
    case "done":
      return `✅ <s>${when} · ${title}</s>`;
    case "skipped":
      return `⏭ <s>${when} · ${title}</s> · skipped`;
    case "partial":
      return `◐ ${when} · ${title} · partly`;
    default:
      return `${clockFor(item.time)} ${when} · <b>${title}</b>${duration}`;
  }
}

function overdueLine(count: number): string {
  return `⚠️ <i>${count === 1 ? "1 overdue task" : `${count} overdue tasks`}</i>`;
}

/** `/today` — "🗓️ Today · Wed, Sep 30", then one line per task. HTML. */
export function todayMessage(
  dateLabel: string,
  items: DayItem[],
  overdueCount: number,
): string {
  const lines = [`🗓️ <b>Today · ${escapeHtml(dateLabel)}</b>`];
  if (overdueCount > 0) lines.push(overdueLine(overdueCount));
  lines.push("");
  lines.push(
    items.length > 0
      ? items.map(dayLine).join("\n")
      : "<i>Nothing planned for today.</i>",
  );
  return lines.join("\n");
}

/** `/next` — the nearest open task, or that the day is clear. */
export function nextMessage(item: DayItem | null): string {
  return item
    ? `⏭ <b>Up next</b>\n\n${dayLine(item)}`
    : "<i>Nothing left for today.</i>";
}

/**
 * Reply to a task added from a message: "Added: Call mom · Thu, Oct 1 ·
 * 18:00", then the same notices the New task form shows (overlapNotice,
 * pastNotice), one per line.
 */
export function createdMessage(
  created: {
    title: string;
    dateLabel: string;
    time: string | null;
    durationMinutes: number;
    repeatLabel: string | null;
  },
  notices: string[],
): string {
  const parts = [created.title, created.dateLabel, created.time ?? "Anytime"];
  if (created.durationMinutes > 0) {
    parts.push(formatDuration(created.durationMinutes));
  }
  if (created.repeatLabel) parts.push(created.repeatLabel);
  return [`Added: ${parts.join(" · ")}`, ...notices].join("\n");
}

/** What a reminder message turns into once one of its buttons is pressed. */
const REMOVED_LINE = "Removed this one";

export type ButtonResult =
  | { action: "done" | "skip" | "remove" | "undo" | "restore" }
  | { action: "snooze15"; until: string };

function resultLabel(result: ButtonResult): string {
  return result.action === "snooze15"
    ? `Snoozed until ${result.until}`
    : {
        done: "✓ Done",
        skip: "Skipped",
        remove: REMOVED_LINE,
        undo: "Removed",
        restore: "Restored",
      }[result.action];
}

/**
 * 2026-11-17 — a pressed message keeps its text (bold title, the live
 * "in 5 min") and its buttons become one grey "✓ Done"; a removed day
 * keeps Undo under it.
 */
export function resultButtons(
  result: ButtonResult,
  occurrenceId?: string,
): InlineKeyboard {
  const rows: InlineButton[][] = [
    [{ text: resultLabel(result), disabled: {} }],
  ];
  if (result.action === "remove" && occurrenceId) {
    rows.push(...removedButtons(occurrenceId).inline_keyboard);
  }
  return { inline_keyboard: rows };
}

/** A message removed before 2026-11-17 says so in its text. */
export function saysRemoved(text: string): boolean {
  return text.endsWith(`\n\n${REMOVED_LINE}`);
}

export function buttonResultMessage(
  original: string,
  result: ButtonResult,
): string {
  // sprint-19-tasks.md п.8 — Undo under "Removed this one" takes that line
  // back rather than stacking a second one under it.
  if (result.action === "restore") {
    const base = original.endsWith(`\n\n${REMOVED_LINE}`)
      ? original.slice(0, -`\n\n${REMOVED_LINE}`.length)
      : original;
    return `${base}\n\nRestored`;
  }
  return `${original}\n\n${resultLabel(result)}`;
}

export const ALREADY_CLOSED_MESSAGE = "This one is no longer open.";

export const TOO_LATE_TO_UNDO_MESSAGE =
  "Too late to undo — open it in the app.";

export const TOO_LATE_TO_CHANGE_MESSAGE =
  "Too late to change — open it in the app.";

export const NEEDS_SEARCH_MESSAGE =
  "Finding a free time is in the app for now:";

export function helpMessage(): string {
  return [
    "Write a task the way you'd say it — “Call mom tomorrow at 18” — and I'll add it.",
    "",
    "/today — what's planned for today",
    "/next — the next task",
    "/lists — your lists: tick items off, add new ones",
    "/help — this message",
    "",
    "Send a screenshot or a PDF of a ticket or a booking and I'll suggest a task — you confirm it first.",
    "",
    "Reminders come with Done, Snooze 15 min and Skip buttons.",
    "Today, Next and Lists are also on the keyboard below.",
  ].join("\n");
}

export function unknownCommandMessage(): string {
  return `I don't know that command.\n\n${helpMessage()}`;
}

export function notLinkedMessage(): string {
  return "This chat isn't connected to an account. Connect it from Settings in the app.";
}

/** After /start with a valid link code, the Sprint 10 confirmation. */
export function connectedMessage(): string {
  return `✓ Connected! You'll get reminders here.\n\n${helpMessage()}`;
}

export const INVALID_CODE_MESSAGE =
  "That code isn't valid or has expired — generate a new one from Settings.";

/** /start again in a chat that's already connected. */
export function linkedMessage(): string {
  return `You're connected.\n\n${helpMessage()}`;
}

export const EMPTY_PHRASE_MESSAGE =
  "Write what to add, the way you'd say it — “Call mom tomorrow at 18”.";

export const MOVED_TO_TOMORROW_MESSAGE = "Moved to tomorrow";

export const BUTTON_FAILED_MESSAGE = "Something went wrong — try again.";

/**
 * sprint-16-tasks.md S16-06 ("Расхождения" п.8) — a button that opens
 * `path` of the app: inside Telegram as the Mini App, through /telegram so
 * it's already signed in. Telegram only takes https Mini App URLs, so with
 * an http `appUrl` (local `next dev`) it stays a plain link.
 */
export function openAppButton(
  text: string,
  appUrl: string,
  path: string,
): InlineButton {
  if (!appUrl.startsWith("https://")) return { text, url: `${appUrl}${path}` };
  return {
    text,
    web_app: {
      url: `${appUrl}/telegram?callbackUrl=${encodeURIComponent(path)}`,
    },
  };
}

/**
 * Under a reminder and under `/next`: Done · Snooze 15 min · Skip, then
 * Open — with "Remove this one" in front of it for a repeating task.
 */
export function occurrenceButtons(occurrence: {
  id: string;
  taskId: string;
  /** `AUTH_URL` — where the app is (openAppButton). */
  appUrl: string;
  recurring: boolean;
  /**
   * sprint-25-tasks.md S25-06 — the task's list: "🛒 Groceries · 3/8"
   * sends it into the chat, to tick off there.
   */
  checklist?: { id: string; label: string } | null;
}): InlineKeyboard {
  const { id, taskId, appUrl, recurring, checklist } = occurrence;
  const second: InlineButton[] = recurring
    ? [
        {
          text: "Remove this one",
          callback_data: buttonData("remove", id),
          style: "danger",
        },
      ]
    : [];
  second.push(openAppButton("Open", appUrl, `/tasks/${taskId}`));
  return {
    inline_keyboard: [
      [
        {
          text: "✓ Done",
          callback_data: buttonData("done", id),
          style: "success",
        },
        { text: "Snooze 15 min", callback_data: buttonData("snooze15", id) },
        { text: "Skip", callback_data: buttonData("skip", id) },
      ],
      second,
      ...(checklist
        ? [
            [
              {
                text: checklist.label,
                callback_data: buttonData("lshow", checklist.id),
              },
            ],
          ]
        : []),
    ],
  };
}

/**
 * Under a task just added from a message: "+1 h · Tomorrow" to fix what
 * the phrase got wrong (п.15), then Undo · Open. +1 h only when the task
 * has a time and an hour later is still the same day; Tomorrow only for a
 * one-off task — a repeating task's date is fixed, as in the edit form.
 */
/**
 * sprint-19-tasks.md п.8 — what "Remove this one" leaves under the message:
 * Undo, for the same 10 minutes as Undo under a new task.
 */
export function removedButtons(occurrenceId: string): InlineKeyboard {
  return {
    inline_keyboard: [
      [
        {
          text: "Undo",
          callback_data: buttonData("restore", occurrenceId),
          style: "primary",
        },
      ],
    ],
  };
}

export function createdButtons(task: {
  id: string;
  /** `AUTH_URL` — where the app is (openAppButton). */
  appUrl: string;
  time: string | null;
  recurring: boolean;
  /** S29-06 — the day may not suit; `moveLabel` null — nowhere to move. */
  unsuitable?: { moveLabel: string | null } | null;
}): InlineKeyboard {
  const fix: InlineButton[] = [];
  if (task.time && task.time < "23:00") {
    fix.push({ text: "+1 h", callback_data: buttonData("later1h", task.id) });
  }
  if (!task.recurring) {
    fix.push({
      text: "Tomorrow",
      callback_data: buttonData("tomorrow", task.id),
    });
  }
  const rows: InlineButton[][] = fix.length > 0 ? [fix] : [];
  if (task.unsuitable) {
    const { moveLabel } = task.unsuitable;
    const answers: InlineButton[] = [
      { text: "Keep it", callback_data: buttonData("ckeep", task.id) },
    ];
    if (moveLabel) {
      answers.unshift({
        text: moveLabel,
        callback_data: buttonData("cmove", task.id),
        style: "success",
      });
    }
    rows.unshift(answers);
  }
  rows.push([
    {
      text: "Undo",
      callback_data: buttonData("undo", task.id),
      style: "primary",
    },
    openAppButton("Open", task.appUrl, `/tasks/${task.id}`),
  ]);
  return { inline_keyboard: rows };
}

// sprint-21-tasks.md п.9 — habits in the morning summary.
export type HabitLineItem = {
  id: string;
  title: string;
  /** Доработка п.2 — what its button does: tick, fill the goal, add a step. */
  mode: "check" | "goal" | "step";
  met: boolean;
  /** "0/2 L" for an amount; null for CHECK. */
  progressLabel: string | null;
  /** "8 h" — today's goal for an amount; null for CHECK. */
  goalAmount: string | null;
  /** "+250 ml" for an amount; null for CHECK. */
  stepLabel: string | null;
  /** Today's value and goal — the progress bar of an amount. */
  value?: number;
  goal?: number;
};

const BAR_CELLS = 5;

/** "▰▰▱▱▱" — how far an amount is towards its goal. */
export function progressBar(value: number, goal: number): string {
  const filled =
    goal > 0 ? Math.min(BAR_CELLS, Math.floor((value / goal) * BAR_CELLS)) : 0;
  return "▰".repeat(filled) + "▱".repeat(BAR_CELLS - filled);
}

/**
 * "Daily · 1/3", then a line per habit ("✓ Exercise", "Water 0/2 L"),
 * and the day's good news below (п.8). Null with no habit today.
 * Доработка п.7 — a line each, so 5–7 habits stay readable.
 */
export function habitsSection(
  items: HabitLineItem[],
  praise: string | null,
): string | null {
  if (items.length === 0) return null;
  const done = items.filter((item) => item.met).length;
  const heading =
    done === items.length
      ? "🌱 <b>Daily · all done</b> ✓"
      : `🌱 <b>Daily · ${done}/${items.length}</b>`;
  const lines = items.map((item) => {
    const title = escapeHtml(item.title);
    if (item.met)
      return `✅ ${title}${item.progressLabel ? ` · ${item.progressLabel}` : ""}`;
    const bar =
      item.mode !== "check" &&
      item.goal !== undefined &&
      item.value !== undefined
        ? ` ${progressBar(item.value, item.goal)}`
        : "";
    return `○ ${title}${bar}${item.progressLabel ? ` ${item.progressLabel}` : ""}`;
  });
  // 2026-10-08 — a folding quote: a long list doesn't push the day away.
  const parts = [
    heading,
    `<blockquote expandable>${lines.join("\n")}</blockquote>`,
  ];
  if (praise) parts.push(`🎉 <i>${escapeHtml(praise)}</i>`);
  return parts.join("\n");
}

/** п.10 — "🌙 Evening check-in", then what's left. HTML. */
export function habitReminderMessage(left: string): string {
  return `🌙 <b>Evening check-in</b>\n\n${escapeHtml(left)}`;
}

export const HABIT_BUTTONS_MAX = 8;

/**
 * п.9 — two habits a row, the ones not done yet, up to 8: "✓ Exercise",
 * "✓ Sleep 8 h", "Water +250 ml". A press redraws the summary, as ✓ on a
 * task does.
 */
export function habitButtons(items: HabitLineItem[]): InlineButton[][] {
  const buttons: InlineButton[] = items
    .filter((item) => !item.met)
    .slice(0, HABIT_BUTTONS_MAX)
    .map((item) =>
      item.mode === "step"
        ? {
            text: `${item.title} ${item.stepLabel}`,
            callback_data: buttonData("hplus", item.id),
            style: "primary" as const,
          }
        : {
            text:
              item.mode === "goal"
                ? `✓ ${item.title} ${item.goalAmount}`
                : `✓ ${item.title}`,
            callback_data: buttonData("hdone", item.id),
            style: "success" as const,
          },
    );
  const rows: InlineButton[][] = [];
  for (let index = 0; index < buttons.length; index += 2) {
    rows.push(buttons.slice(index, index + 2));
  }
  return rows;
}

export const SUMMARY_BUTTONS_MAX = 8;

/**
 * п.19 — under the morning summary: "✓ 18:00 Gym", one row per task still
 * open, up to 8 (the text above lists the whole day). Done from here
 * redraws the summary rather than adding a line, as a reminder does.
 * 2026-10-13 — a task later than now is "19:30 Pilates ›" instead, plain:
 * it opens summaryTaskMenu, since in the morning it's Skip or Tomorrow
 * that's wanted, not Done.
 */
export function summaryButtons(
  open: { id: string; time: string | null; title: string; later: boolean }[],
): InlineKeyboard | undefined {
  if (open.length === 0) return undefined;
  return {
    inline_keyboard: open.slice(0, SUMMARY_BUTTONS_MAX).map((item) => [
      item.later
        ? {
            text: `${item.time} ${item.title} ›`,
            callback_data: buttonData("smenu", item.id),
          }
        : {
            // "✓ Buy groceries" for a task without a time (sprint-18 п.20).
            text: item.time
              ? `✓ ${item.time} ${item.title}`
              : `✓ ${item.title}`,
            callback_data: buttonData("sdone", item.id),
            style: "success",
          },
    ]),
  };
}

/**
 * 2026-10-13 — what "19:30 Pilates ›" turns the summary's buttons into:
 * Skip today · Tomorrow (one-off; a repeating task's day is fixed), then
 * Remove this one (repeating), then Done (plain — done early) · Back.
 * No Delete: Skip already means "not today", and the app deletes.
 */
export function summaryTaskMenu(occurrence: {
  id: string;
  recurring: boolean;
}): InlineKeyboard {
  const { id, recurring } = occurrence;
  const first: InlineButton[] = [
    { text: "Skip today", callback_data: buttonData("sskip", id) },
  ];
  if (!recurring) {
    first.push({ text: "Tomorrow", callback_data: buttonData("smove", id) });
  }
  return {
    inline_keyboard: [
      first,
      ...(recurring
        ? [
            [
              {
                text: "Remove this one",
                callback_data: buttonData("sremove", id),
                style: "danger" as const,
              },
            ],
          ]
        : []),
      [
        { text: "✓ Done", callback_data: buttonData("sdone", id) },
        { text: "‹ Back", callback_data: buttonData("sback", id) },
      ],
    ],
  };
}

/**
 * 2026-10-13 — on top of the redrawn summary after "Remove this one" from
 * its menu: Undo, as under a reminder (removedButtons), until the next
 * redraw.
 */
export function summaryUndoRow(occurrenceId: string): InlineButton[] {
  return [
    {
      text: "Undo",
      callback_data: buttonData("srestore", occurrenceId),
      style: "primary",
    },
  ];
}

/**
 * п.14 — Today · Next under the message input, kept there by Telegram once
 * sent (with the "connected" and help messages).
 */
export function replyKeyboard(): ReplyKeyboard {
  return {
    keyboard: [[{ text: "Today" }, { text: "Next" }, { text: "Lists" }]],
    resize_keyboard: true,
    is_persistent: true,
  };
}

// --- sprint-24-tasks.md — a task from a picture ------------------------------

export const READING_PICTURE_MESSAGE = "🔎 Reading the picture…";

/** решение 14 — nothing that looks like a date or a time. */
export const NOTHING_IN_PICTURE_MESSAGE =
  "I couldn't find a date or time in this picture. Write the task as text, or try a clearer screenshot.";

export const PICTURE_FAILED_MESSAGE =
  "I couldn't read this picture. Try again, or write the task as text.";

// 2026-11-13 — a PDF ticket is read from its own text (lib/pdf).
export const READING_PDF_MESSAGE = "🔎 Reading the PDF…";

/** A scan: no text inside, only a picture of it. */
export const PDF_WITHOUT_TEXT_MESSAGE =
  "This PDF has no text I can read — it's a scan. Send a screenshot of the ticket, or write the task as text.";

export const NOTHING_IN_PDF_MESSAGE =
  "I couldn't find a date or time in this PDF. Write the task as text.";

export const PDF_FAILED_MESSAGE =
  "I couldn't read this PDF. Try again, or write the task as text.";

export const DRAFT_GONE_MESSAGE =
  "This draft is gone — send the picture again.";

export const PICK_A_TIME_FIRST_MESSAGE = "Pick the date and time first.";

export const DRAFT_CANCELLED_MESSAGE = "Cancelled — nothing saved.";

/**
 * решение 2 — "📷 From your picture", the task as it would be saved, its
 * notes in italics; or, with readings to choose from (решение 4), the
 * question. Labels arrive formatted; everything read is escaped (HTML).
 */
export function pictureDraftMessage(draft: {
  title: string;
  /** "Fri, Oct 30 · 10:45 · 2 h"; null while the reading isn't chosen. */
  whenLabel: string | null;
  notes: string | null;
  choosing: boolean;
}): string {
  const lines = [
    "📷 <b>From your picture</b>",
    "",
    `<b>${escapeHtml(draft.title)}</b>`,
  ];
  if (draft.whenLabel) lines.push(escapeHtml(draft.whenLabel));
  if (draft.notes) lines.push("", `<i>${escapeHtml(draft.notes)}</i>`);
  lines.push(
    "",
    draft.choosing ? "Which date and time is it?" : "Add it as a task?",
  );
  return lines.join("\n");
}

/**
 * Under a draft: a button per reading while choosing, else ✓ Add (green);
 * then ✎ Edit (New task in the app, filled in) and ✕ Cancel.
 */
export function pictureDraftButtons(draft: {
  id: string;
  /** AUTH_URL — where the app is (openAppButton). */
  appUrl: string;
  /** Formatted readings to choose from; empty — the draft has one. */
  optionLabels: string[];
}): InlineKeyboard {
  const first: InlineButton[][] =
    draft.optionLabels.length > 0
      ? draft.optionLabels.map((label, index) => [
          {
            text: label,
            callback_data: buttonData("dpick", `${draft.id}-${index}`),
            style: "primary",
          },
        ])
      : [
          [
            {
              text: "✓ Add",
              callback_data: buttonData("dadd", draft.id),
              style: "success",
            },
          ],
        ];
  return {
    inline_keyboard: [
      ...first,
      [
        openAppButton("✎ Edit", draft.appUrl, `/tasks/new?draft=${draft.id}`),
        { text: "✕ Cancel", callback_data: buttonData("dcancel", draft.id) },
      ],
    ],
  };
}
