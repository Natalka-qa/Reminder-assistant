import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { User } from "@prisma/client";
import { env } from "@/lib/env";
import { addMinutes, formatDateInZone, formatTimeInZone } from "@/lib/date";
import { formatCalendarDate } from "@/lib/date/calendar-date";
import { runInTransaction } from "@/lib/db/transaction";
import {
  ALREADY_CLOSED_MESSAGE,
  buttonResultMessage,
  connectedMessage,
  createdButtons,
  createdMessage,
  DRAFT_CANCELLED_MESSAGE,
  DRAFT_GONE_MESSAGE,
  EMPTY_PHRASE_MESSAGE,
  helpMessage,
  INVALID_CODE_MESSAGE,
  linkedMessage,
  NEEDS_SEARCH_MESSAGE,
  nextMessage,
  notLinkedMessage,
  occurrenceButtons,
  openAppButton,
  PICK_A_TIME_FIRST_MESSAGE,
  MOVED_TO_TOMORROW_MESSAGE,
  resultButtons,
  saysRemoved,
  replyKeyboard,
  summaryTaskMenu,
  todayMessage,
  TOO_LATE_TO_CHANGE_MESSAGE,
  TOO_LATE_TO_UNDO_MESSAGE,
  unknownCommandMessage,
} from "@/lib/telegram/bot-messages";
import type { ParsedUpdate } from "@/lib/telegram/parse-update";
import {
  answerTelegramButton,
  editTelegramButtons,
  editTelegramMessage,
  sendTelegramMessage,
} from "@/lib/telegram/send-telegram-message";
import { dashboardService } from "@/features/scheduling/dashboard.service";
import { occurrenceService } from "@/features/scheduling/occurrence.service";
import {
  InvalidOccurrenceTransitionError,
  OccurrenceNotFoundError,
  OccurrenceNotRemovableError,
  OccurrenceNotRestorableError,
} from "@/features/scheduling/occurrence.errors";
import {
  NO_CLEAR_DAY_MESSAGE,
  neutralMoveLabel,
  neutralNotice,
} from "@/features/cycle/cycle-messages";
import { cyclePlanningService } from "@/features/cycle/cycle-planning.service";
import { slotService } from "@/features/scheduling/slot.service";
import { notificationService } from "@/features/notifications/notification.service";
import {
  formatWhenDate,
  overlapNotice,
  pastNotice,
  repeatHint,
} from "@/features/tasks/new-task-fields";
import { taskInputsFromPhrase } from "@/features/tasks/phrase-task-input";
import { taskService } from "@/features/tasks/task.service";
import {
  TaskNotFoundError,
  TaskValidationError,
} from "@/features/tasks/task.errors";
import { userService } from "@/features/user/user.service";
import { habitService } from "@/features/habits/habit.service";
import { HabitNotFoundError } from "@/features/habits/habit.errors";
import {
  canFixCreatedTask,
  canUndoRemoval,
  dayItem,
  localNow,
  pickNext,
  shiftedTaskInput,
} from "./bot-view";
import { buildSummary } from "./telegram-summary.service";
import { draftReply, readPictureTask } from "./telegram-picture.service";
import { taskDraftService } from "@/features/task-drafts/task-draft.service";
import { draftTaskInput } from "@/features/task-drafts/task-draft-view";
import { isActionableOccurrenceStatus } from "@/features/scheduling/occurrence-status";
import { pickCurrentOccurrence } from "@/features/scheduling/occurrence-selection";
import { editTaskValues } from "@/features/tasks/edit-task-fields";
import type { CreateTaskInput } from "@/lib/validation/task";
import { checklistLinkService } from "@/features/checklists/checklist-link.service";
import {
  checklistNewsService,
  tellOthers,
} from "@/features/checklists/checklist-news.service";
import { checklistService } from "@/features/checklists/checklist.service";
import {
  ChecklistFullError,
  ChecklistNotFoundError,
} from "@/features/checklists/checklist.errors";
import {
  addedItemsMessage,
  addItemsPrompt,
  LIST_GONE_MESSAGE,
  listButtons,
  listMessage,
  listsButtons,
  listsMessage,
  type ChatList,
} from "@/lib/telegram/checklist-messages";

type Button = Extract<ParsedUpdate, { kind: "button" }>;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// The same pages the web actions revalidate after a change, so Home, Tasks
// and Calendar show what the chat just did.
function revalidateAfterChange(taskId: string) {
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/calendar");
}

function isClosedError(error: unknown): boolean {
  return (
    error instanceof OccurrenceNotFoundError ||
    error instanceof InvalidOccurrenceTransitionError ||
    error instanceof OccurrenceNotRemovableError ||
    error instanceof TaskNotFoundError ||
    // An archived or deleted habit's button in an old summary.
    error instanceof HabitNotFoundError
  );
}

/**
 * sprint-15-tasks.md S15-05 — the bot: every update the webhook reads,
 * answered from the same services and database as the web, as the user
 * whose chat it came from (п.6). Ownership is each service's own check: a
 * button carrying someone else's id finds nothing.
 */
export const telegramBotService = {
  async handleUpdate(update: ParsedUpdate, now = new Date()): Promise<void> {
    if (update.kind === "start" && update.code) {
      const linked = await userService.linkTelegramFromCode(
        update.code,
        update.chatId,
      );
      await (linked
        ? sendTelegramMessage(
            update.chatId,
            connectedMessage(),
            replyKeyboard(),
          )
        : sendTelegramMessage(update.chatId, INVALID_CODE_MESSAGE));
      return;
    }

    const user = await userService.getUserByTelegramChat(update.chatId);
    if (!user) {
      await (update.kind === "button" || update.kind === "unknown-button"
        ? answerTelegramButton(update.callbackId, notLinkedMessage())
        : sendTelegramMessage(update.chatId, notLinkedMessage()));
      return;
    }

    switch (update.kind) {
      case "start":
        return sendTelegramMessage(
          update.chatId,
          linkedMessage(),
          replyKeyboard(),
        );
      case "unknown-command":
        return sendTelegramMessage(
          update.chatId,
          unknownCommandMessage(),
          replyKeyboard(),
        );
      case "unknown-button":
        return answerTelegramButton(update.callbackId, ALREADY_CLOSED_MESSAGE);
      case "text":
        return addTask(user, update.chatId, update.text, now);
      case "list-items":
        return addListItems(
          user,
          update.chatId,
          update.checklistId,
          update.text,
        );
      case "picture":
        return readPictureTask(user, update.chatId, update.fileId, now);
      case "pdf":
        return readPictureTask(user, update.chatId, update.fileId, now, "pdf");
      case "button":
        return pressButton(user, update, now);
      case "command":
        switch (update.name) {
          case "help":
            return sendTelegramMessage(
              update.chatId,
              helpMessage(),
              replyKeyboard(),
            );
          case "today":
            return showToday(user, update.chatId, now);
          case "next":
            return showNext(user, update.chatId, now);
          case "lists":
            return showLists(user, update.chatId);
          case "add":
            return update.args
              ? addTask(user, update.chatId, update.args, now)
              : sendTelegramMessage(update.chatId, EMPTY_PHRASE_MESSAGE);
        }
    }
  },
};

// 2026-10-15 — Today is the morning summary as of now: the same text,
// habits and buttons (✓ for what's started, a menu for what's ahead), so
// its buttons redraw it as they redraw the summary. A day with nothing at
// all still answers "Nothing planned for today".
async function showToday(user: User, chatId: string, now: Date) {
  const summary = await buildSummary(user, now);
  if (summary) {
    await sendTelegramMessage(chatId, summary.text, summary.buttons, {
      html: true,
    });
    return;
  }
  const dateLabel = formatDateInZone(now, user.timezone, "ccc, LLL d");
  await sendTelegramMessage(chatId, todayMessage(dateLabel, [], 0), undefined, {
    html: true,
  });
}

// --- sprint-25-tasks.md S25-06 — lists -------------------------------------

function revalidateLists(checklistId: string) {
  revalidatePath("/lists");
  revalidatePath(`/lists/${checklistId}`);
  revalidatePath("/dashboard");
  revalidatePath("/tasks/[id]", "page");
}

function chatList(list: {
  id: string;
  title: string;
  icon: string;
  progress: { done: number; total: number };
}): ChatList {
  return { id: list.id, title: list.title, icon: list.icon, ...list.progress };
}

/** /lists — a new message, or `messageId` redrawn ("‹ Lists"). */
async function showLists(user: User, chatId: string, messageId?: number) {
  const lists = (await checklistService.getAll(user.id)).map(chatList);
  const text = listsMessage(lists);
  const buttons = listsButtons(lists, env.AUTH_URL);
  await (messageId === undefined
    ? sendTelegramMessage(chatId, text, buttons, { html: true })
    : editTelegramMessage(chatId, messageId, text, buttons, { html: true }));
}

/** One list with its items as buttons — new, or `messageId` redrawn. */
async function showList(
  user: User,
  chatId: string,
  checklistId: string,
  messageId?: number,
) {
  const list = await checklistService.getOne(user.id, checklistId);
  if (!list || list.archivedAt) throw new ChecklistNotFoundError();
  const view = chatList(list);
  const text = listMessage(view, list.items, list.currency);
  const buttons = listButtons(view, list.items, env.AUTH_URL, {
    back: true,
    currency: list.currency,
  });
  await (messageId === undefined
    ? sendTelegramMessage(chatId, text, buttons, { html: true })
    : editTelegramMessage(chatId, messageId, text, buttons, { html: true }));
}

/** Q1 — the reply to "Send items for …": add them, show the list again. */
async function addListItems(
  user: User,
  chatId: string,
  checklistId: string,
  text: string,
) {
  let added: number;
  let links: string[];
  try {
    ({ added, links } = await checklistService.addItems(
      user.id,
      checklistId,
      text,
    ));
  } catch (error) {
    if (error instanceof ChecklistNotFoundError) {
      await sendTelegramMessage(chatId, LIST_GONE_MESSAGE);
      return;
    }
    if (error instanceof ChecklistFullError) {
      await sendTelegramMessage(chatId, error.message);
      return;
    }
    throw error;
  }
  revalidateLists(checklistId);
  const list = await checklistService.getOne(user.id, checklistId);
  if (!list) return;
  await sendTelegramMessage(
    chatId,
    addedItemsMessage(added, chatList(list)),
    undefined,
    { html: true },
  );
  if (added > 0) await showList(user, chatId, checklistId);
  // sprint-27-tasks.md S27-06 — after the answer to Telegram; the chat shows
  // the names from the pages next time the list is opened.
  after(async () => {
    await Promise.all(
      links.map((id) => checklistLinkService.fill(user.id, id)),
    );
    // S27-05
    await checklistNewsService.tell(user.id, checklistId);
  });
}

async function showNext(user: User, chatId: string, now: Date) {
  const today = await dashboardService.getTodayTasks(
    user.id,
    user.timezone,
    now,
  );
  const next = pickNext(today, now);
  if (!next) {
    await sendTelegramMessage(chatId, nextMessage(null), undefined, {
      html: true,
    });
    return;
  }
  await sendTelegramMessage(
    chatId,
    nextMessage(dayItem(next, user.timezone)),
    occurrenceButtons({
      id: next.id,
      taskId: next.taskId,
      appUrl: env.AUTH_URL,
      recurring: next.task.recurrenceRule !== null,
    }),
    { html: true },
  );
}

async function addTask(user: User, chatId: string, text: string, now: Date) {
  const { today, nowMinutes } = localNow(now, user.timezone);
  // "Dance every Mon at 19 and Wed at 20" is two tasks, each with its own
  // reply and buttons; anything else is one.
  const phrases = taskInputsFromPhrase(text, {
    today,
    nowMinutes,
    defaultReminderMinutes: user.defaultReminderMinutes,
  });
  const [first] = phrases;
  if (first.status === "empty") {
    await sendTelegramMessage(chatId, EMPTY_PHRASE_MESSAGE);
    return;
  }
  if (first.status === "needs-search") {
    await sendTelegramMessage(chatId, NEEDS_SEARCH_MESSAGE, {
      inline_keyboard: [
        [openAppButton("Open New task", env.AUTH_URL, "/tasks/new")],
      ],
    });
    return;
  }

  for (const phrase of phrases) {
    if (phrase.status !== "ready") continue;
    const { input } = phrase;
    let taskId: string;
    try {
      const { task } = await taskService.createTask(
        user.id,
        user.timezone,
        input,
      );
      taskId = task.id;
    } catch (error) {
      if (error instanceof TaskValidationError) {
        await sendTelegramMessage(chatId, error.message);
        return;
      }
      throw error;
    }
    revalidateAfterChange(taskId);

    const reply = await createdReply(user, taskId, input, now);
    await sendTelegramMessage(chatId, reply.text, reply.buttons);
  }
}

/**
 * "Added: …" with its notices and buttons — for a task just added, and
 * again after +1 h / Tomorrow moved it. Overlaps are checked with the task
 * itself left out (S14-02), so it's the same notice the form shows before
 * saving. A failed check only drops the overlap line.
 */
async function createdReply(
  user: User,
  taskId: string,
  saved: Pick<
    CreateTaskInput,
    | "title"
    | "date"
    | "time"
    | "durationMinutes"
    | "repeatFrequency"
    | "repeatDaysOfWeek"
    | "repeatInterval"
    | "repeatUntil"
  >,
  now: Date,
) {
  const { today, nowMinutes } = localNow(now, user.timezone);
  // A task without a time overlaps nothing and is never "already past"
  // today (sprint-18-tasks.md); the chat's own handling of it is S18-08.
  const time = saved.time;
  const preview = time
    ? await slotService
        .previewOverlaps(user.id, user.timezone, {
          date: saved.date,
          time,
          durationMinutes: saved.durationMinutes,
          excludeTaskId: taskId,
        })
        .catch(() => null)
    : null;
  // sprint-29-tasks.md S29-06 — a period is likely then. Said without
  // naming it: the chat shows on a locked screen.
  const cycle = await cyclePlanningService
    .checkSaved(user.id, user.timezone, taskId, now)
    .catch(() => null);
  const notices = [
    preview ? overlapNotice(preview.tasks, preview.busyCount) : null,
    time ? pastNotice(saved.date, time, today, nowMinutes) : null,
    cycle ? neutralNotice(cycle) : null,
  ].filter((notice): notice is string => notice !== null);
  return {
    text: createdMessage(
      {
        title: saved.title,
        // "Tomorrow · Oct 2" reads as two parts of the line's own "·" list.
        dateLabel: formatWhenDate(saved.date, today).replace(" · ", ", "),
        time: time ?? null,
        durationMinutes: saved.durationMinutes,
        repeatLabel: repeatLabel(saved, today, time ?? null),
      },
      notices,
    ),
    buttons: createdButtons({
      id: taskId,
      appUrl: env.AUTH_URL,
      time: time ?? null,
      recurring: saved.repeatFrequency !== "NONE",
      unsuitable: cycle && { moveLabel: neutralMoveLabel(cycle) },
    }),
  };
}

// "Every Mon, Wed", "Every day", "Every 2 days until Oct 31"
// (sprint-20-tasks.md п.2–4).
function repeatLabel(
  saved: {
    repeatFrequency: "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";
    repeatDaysOfWeek: number[];
    repeatInterval?: number;
    repeatUntil?: string;
    date: string;
  },
  today: string,
  time: string | null,
): string | null {
  const repeat = saved.repeatFrequency;
  if (repeat === "NONE") return null;
  const until = saved.repeatUntil
    ? ` until ${formatCalendarDate(saved.repeatUntil, { month: "short", day: "numeric" })}`
    : "";
  if (repeat === "WEEKLY") {
    return `Every ${saved.repeatDaysOfWeek.map((day) => WEEKDAYS[day - 1]).join(", ")}${until}`;
  }
  if (repeat === "DAILY") {
    const interval = saved.repeatInterval ?? 1;
    return `${interval > 1 ? `Every ${interval} days` : "Every day"}${until}`;
  }
  return `${repeatHint(repeat, saved.date, today, time) ?? "Every month"}${until}`;
}

type SavedTask = NonNullable<Awaited<ReturnType<typeof taskService.getTask>>>;

/** The task as the edit form would save it, its time or day moved. */
function savedInput(
  user: User,
  task: SavedTask,
  action: Parameters<typeof shiftedTaskInput>[1],
  now: Date,
) {
  const start =
    pickCurrentOccurrence(task.occurrences, now)?.scheduledStart ?? now;
  return shiftedTaskInput(
    editTaskValues(task, {
      date: formatDateInZone(start, user.timezone, "yyyy-LL-dd"),
      time: formatTimeInZone(start, user.timezone),
    }),
    action,
  );
}

/** S29-06 — "Move to …": worked out again, as the button may be old. */
async function moveToClearDay(
  user: User,
  task: SavedTask,
  now: Date,
): Promise<boolean> {
  if (task.recurrenceRule !== null) {
    return (
      (await cyclePlanningService.moveSeriesDays(
        user.id,
        user.timezone,
        task.id,
      )) > 0
    );
  }
  const warning = await cyclePlanningService.checkSaved(
    user.id,
    user.timezone,
    task.id,
    now,
  );
  const input =
    warning?.move && savedInput(user, task, { date: warning.move.date }, now);
  if (!input) return false;
  await taskService.updateTask(user.id, task.id, user.timezone, input);
  return true;
}

// What the summary's buttons redraw it as: the day as it now stands.
async function redrawSummary(
  user: User,
  now: Date,
  chatId: string,
  messageId: number,
  undoRemoved?: string,
) {
  const summary = await buildSummary(user, now, undoRemoved);
  if (!summary) return;
  await editTelegramMessage(chatId, messageId, summary.text, summary.buttons, {
    html: true,
  });
}

async function pressButton(user: User, press: Button, now: Date) {
  const { chatId, callbackId, messageId, messageText, action, id } = press;
  try {
    switch (action) {
      case "done":
      case "skip":
      case "remove": {
        const occurrence = await (action === "done"
          ? occurrenceService.completeOccurrence(user.id, id)
          : action === "skip"
            ? occurrenceService.skipOccurrence(user.id, id)
            : occurrenceService.removeOccurrence(user.id, id));
        revalidateAfterChange(occurrence.taskId);
        // 2026-11-17 — the text stays; a grey "✓ Done" replaces the
        // buttons (sprint-19-tasks.md п.8 — a removed day keeps Undo).
        await editTelegramButtons(
          chatId,
          messageId,
          resultButtons({ action }, occurrence.id),
        );
        break;
      }
      case "restore": {
        const occurrence = await occurrenceService.getOccurrence(user.id, id);
        if (!occurrence) throw new OccurrenceNotFoundError(id);
        if (!canUndoRemoval(occurrence.updatedAt, now)) {
          await answerTelegramButton(callbackId, TOO_LATE_TO_UNDO_MESSAGE);
          return;
        }
        try {
          await occurrenceService.restoreOccurrence(
            user.id,
            id,
            user.timezone,
            now,
          );
        } catch (error) {
          if (error instanceof OccurrenceNotRestorableError) {
            await answerTelegramButton(callbackId, error.message);
            return;
          }
          throw error;
        }
        revalidateAfterChange(occurrence.taskId);
        // One removed before 2026-11-17 has "Removed this one" in its text.
        await (saysRemoved(messageText)
          ? editTelegramMessage(
              chatId,
              messageId,
              buttonResultMessage(messageText, { action: "restore" }),
            )
          : editTelegramButtons(
              chatId,
              messageId,
              resultButtons({ action: "restore" }),
            ));
        break;
      }
      case "snooze15": {
        const occurrence = await runInTransaction((tx) =>
          notificationService.snoozeOccurrence(
            user.id,
            id,
            "15m",
            user.timezone,
            tx,
            now,
          ),
        );
        revalidateAfterChange(occurrence.taskId);
        await editTelegramButtons(
          chatId,
          messageId,
          resultButtons({
            action: "snooze15",
            until: formatTimeInZone(addMinutes(now, 15), user.timezone),
          }),
        );
        break;
      }
      case "undo": {
        const task = await taskService.getTask(user.id, id);
        if (!task) throw new TaskNotFoundError(id);
        if (!canFixCreatedTask(task, now)) {
          await answerTelegramButton(callbackId, TOO_LATE_TO_UNDO_MESSAGE);
          return;
        }
        await taskService.deleteTask(user.id, id);
        revalidateAfterChange(id);
        await editTelegramButtons(
          chatId,
          messageId,
          resultButtons({ action: "undo" }),
        );
        break;
      }
      case "sdone":
      case "sskip":
      case "sremove": {
        // п.19 — Done from the morning summary: mark it, then redraw the
        // summary as it now stands (✓ in the list, no button for it).
        // 2026-10-13 — Skip today and Remove this one from a later task's
        // menu the same way; a removed day gets Undo on top.
        const occurrence = await (action === "sdone"
          ? occurrenceService.completeOccurrence(user.id, id)
          : action === "sskip"
            ? occurrenceService.skipOccurrence(user.id, id)
            : occurrenceService.removeOccurrence(user.id, id));
        revalidateAfterChange(occurrence.taskId);
        await redrawSummary(
          user,
          now,
          chatId,
          messageId,
          action === "sremove" ? occurrence.id : undefined,
        );
        break;
      }
      case "srestore": {
        // Undo above the summary — as "restore" under a reminder.
        const occurrence = await occurrenceService.getOccurrence(user.id, id);
        if (!occurrence) throw new OccurrenceNotFoundError(id);
        if (!canUndoRemoval(occurrence.updatedAt, now)) {
          await answerTelegramButton(callbackId, TOO_LATE_TO_UNDO_MESSAGE);
          return;
        }
        try {
          await occurrenceService.restoreOccurrence(
            user.id,
            id,
            user.timezone,
            now,
          );
        } catch (error) {
          if (error instanceof OccurrenceNotRestorableError) {
            await answerTelegramButton(callbackId, error.message);
            return;
          }
          throw error;
        }
        revalidateAfterChange(occurrence.taskId);
        await redrawSummary(user, now, chatId, messageId);
        break;
      }
      case "smenu": {
        // 2026-10-13 — "19:30 Pilates ›": its menu in place of the
        // summary's buttons, the task's name as a toast.
        const occurrence = await occurrenceService.getOccurrence(user.id, id);
        if (!occurrence) throw new OccurrenceNotFoundError(id);
        if (!isActionableOccurrenceStatus(occurrence.status)) {
          await answerTelegramButton(callbackId, ALREADY_CLOSED_MESSAGE);
          // Unchanged since it was drawn is fine — Telegram refuses that.
          await redrawSummary(user, now, chatId, messageId).catch(() => {});
          return;
        }
        await editTelegramButtons(
          chatId,
          messageId,
          summaryTaskMenu({
            id,
            recurring: occurrence.task.recurrenceRule !== null,
          }),
        );
        await answerTelegramButton(
          callbackId,
          `${formatTimeInZone(occurrence.scheduledStart, user.timezone)} ${occurrence.task.title}`,
        );
        return;
      }
      case "sback":
        await redrawSummary(user, now, chatId, messageId);
        break;
      case "smove": {
        // Tomorrow from the menu: a one-off task's day moved, as "Tomorrow"
        // under a new task does — without its 10-minute window.
        const occurrence = await occurrenceService.getOccurrence(user.id, id);
        if (!occurrence) throw new OccurrenceNotFoundError(id);
        const task = await taskService.getTask(user.id, occurrence.taskId);
        if (!task) throw new TaskNotFoundError(occurrence.taskId);
        const input = isActionableOccurrenceStatus(occurrence.status)
          ? shiftedTaskInput(
              editTaskValues(task, {
                date: formatDateInZone(
                  occurrence.scheduledStart,
                  user.timezone,
                  "yyyy-LL-dd",
                ),
                time: formatTimeInZone(
                  occurrence.scheduledStart,
                  user.timezone,
                ),
              }),
              "tomorrow",
            )
          : null;
        if (!input) {
          await answerTelegramButton(callbackId, ALREADY_CLOSED_MESSAGE);
          return;
        }
        try {
          await taskService.updateTask(user.id, task.id, user.timezone, input);
        } catch (error) {
          if (error instanceof TaskValidationError) {
            await answerTelegramButton(callbackId, error.message);
            return;
          }
          throw error;
        }
        revalidateAfterChange(task.id);
        await redrawSummary(user, now, chatId, messageId);
        await answerTelegramButton(callbackId, MOVED_TO_TOMORROW_MESSAGE);
        return;
      }
      case "dadd": {
        // sprint-24-tasks.md решение 2 — the draft becomes a task, as one
        // typed in the chat would: "Added: …" with Undo, +1 h, Tomorrow.
        const draft = await taskDraftService.get(user.id, id);
        if (!draft) {
          await answerTelegramButton(callbackId, DRAFT_GONE_MESSAGE);
          return;
        }
        if (draft.options.length > 0) {
          await answerTelegramButton(callbackId, PICK_A_TIME_FIRST_MESSAGE);
          return;
        }
        const { today } = localNow(now, user.timezone);
        const input = draftTaskInput(draft, {
          today,
          defaultReminderMinutes: user.defaultReminderMinutes,
        });
        let taskId: string;
        try {
          ({
            task: { id: taskId },
          } = await taskService.createTask(user.id, user.timezone, input));
        } catch (error) {
          if (error instanceof TaskValidationError) {
            await answerTelegramButton(callbackId, error.message);
            return;
          }
          throw error;
        }
        await taskDraftService.delete(user.id, id);
        revalidateAfterChange(taskId);
        const reply = await createdReply(user, taskId, input, now);
        await editTelegramMessage(chatId, messageId, reply.text, reply.buttons);
        break;
      }
      case "dpick": {
        // решение 4 — "<draft id>-<reading>": that reading, then Add.
        const split = id.lastIndexOf("-");
        const draft = await taskDraftService.choose(
          user.id,
          id.slice(0, split),
          Number(id.slice(split + 1)),
        );
        if (!draft) {
          await answerTelegramButton(callbackId, DRAFT_GONE_MESSAGE);
          return;
        }
        const reply = draftReply(draft, localNow(now, user.timezone).today);
        await editTelegramMessage(
          chatId,
          messageId,
          reply.text,
          reply.buttons,
          {
            html: true,
          },
        );
        break;
      }
      case "lopen":
      case "lshow":
        await showList(
          user,
          chatId,
          id,
          action === "lopen" ? messageId : undefined,
        );
        break;
      case "lback":
        await showLists(user, chatId, messageId);
        break;
      case "ltog": {
        const { checklistId, checked } = await checklistService.toggleItem(
          user.id,
          id,
        );
        if (checked) tellOthers(user.id, checklistId);
        revalidateLists(checklistId);
        await showList(user, chatId, checklistId, messageId);
        break;
      }
      case "ladd": {
        const list = await checklistService.getOne(user.id, id);
        if (!list) throw new ChecklistNotFoundError();
        await sendTelegramMessage(
          chatId,
          addItemsPrompt(chatList(list), env.AUTH_URL),
          { force_reply: true, input_field_placeholder: "Milk, bread, eggs" },
          { html: true },
        );
        break;
      }
      case "dcancel":
        await taskDraftService.delete(user.id, id);
        await editTelegramMessage(chatId, messageId, DRAFT_CANCELLED_MESSAGE);
        break;
      case "hdone":
      case "hplus": {
        // sprint-21-tasks.md п.9 — a habit from the morning summary: mark
        // it, then redraw the summary, as "sdone" does.
        await habitService.markFromChat(
          user.id,
          id,
          action,
          user.timezone,
          now,
        );
        revalidatePath("/dashboard");
        revalidatePath("/progress");
        await redrawSummary(user, now, chatId, messageId);
        break;
      }
      case "cmove":
      case "ckeep": {
        // sprint-29-tasks.md S29-06 — then the message as the task now is.
        const task = await taskService.getTask(user.id, id);
        if (!task) throw new TaskNotFoundError(id);
        if (action === "ckeep") {
          await cyclePlanningService.keepAnyway(user.id, id);
        } else {
          const moved = await moveToClearDay(user, task, now);
          if (!moved) {
            await answerTelegramButton(callbackId, NO_CLEAR_DAY_MESSAGE);
            return;
          }
        }
        revalidateAfterChange(id);
        const saved = await taskService.getTask(user.id, id);
        const input = saved && savedInput(user, saved, "as-is", now);
        if (!input) throw new TaskNotFoundError(id);
        const reply = await createdReply(user, id, input, now);
        await editTelegramMessage(chatId, messageId, reply.text, reply.buttons);
        break;
      }
      case "later1h":
      case "tomorrow": {
        // п.15 — the same window as Undo, then the task as the edit form
        // would save it with only the time or the date moved.
        const task = await taskService.getTask(user.id, id);
        if (!task) throw new TaskNotFoundError(id);
        if (!canFixCreatedTask(task, now)) {
          await answerTelegramButton(callbackId, TOO_LATE_TO_CHANGE_MESSAGE);
          return;
        }
        const input = savedInput(user, task, action, now);
        if (!input) {
          await answerTelegramButton(callbackId, ALREADY_CLOSED_MESSAGE);
          return;
        }
        try {
          await taskService.updateTask(user.id, id, user.timezone, input);
        } catch (error) {
          if (error instanceof TaskValidationError) {
            await answerTelegramButton(callbackId, error.message);
            return;
          }
          throw error;
        }
        revalidateAfterChange(id);
        const reply = await createdReply(user, id, input, now);
        await editTelegramMessage(chatId, messageId, reply.text, reply.buttons);
        break;
      }
    }
  } catch (error) {
    if (error instanceof ChecklistNotFoundError) {
      await answerTelegramButton(callbackId, LIST_GONE_MESSAGE);
      return;
    }
    if (isClosedError(error)) {
      await answerTelegramButton(callbackId, ALREADY_CLOSED_MESSAGE);
      return;
    }
    await answerTelegramButton(callbackId).catch(() => {});
    throw error;
  }
  await answerTelegramButton(callbackId);
}
