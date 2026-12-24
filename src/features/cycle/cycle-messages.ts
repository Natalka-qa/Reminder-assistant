import { escapeHtml } from "@/lib/telegram/bot-messages";
import { shortDay, type CycleWarning } from "./cycle-planning";

// sprint-29-tasks.md S29-06 — everything about the cycle that leaves the
// app, for Telegram and email. It shows on a locked screen and passes
// through other services, so it never names the reason.

export const NO_CLEAR_DAY_MESSAGE =
  "No free day to move to — open it in the app.";

export function neutralNotice({ activity, series }: CycleWarning): string {
  const line = series
    ? "Some of these days may not suit you — check your calendar."
    : "This day may not suit you — check your calendar.";
  // A visit may need its day, or not wait at all.
  return activity === "DOCTOR" ? `${line} If it's urgent, keep it.` : line;
}

/** The button; null — there's nowhere to move. */
export function neutralMoveLabel({
  move,
  movableDays,
  dates,
}: CycleWarning): string | null {
  if (move) return `Move to ${shortDay(move.date)}`;
  if (movableDays === 0) return null;
  return dates.length === 1 ? "Move that day" : "Move those days";
}

export function cycleReminderMessage(url: string) {
  const title = "A reminder from your calendar";
  const line = "Have a look at the next few days.";
  return {
    telegram: `🗓️ <b>${title}</b>\n${line}`,
    email: {
      subject: title,
      text: `${line}\n\n${url}`,
      html: `<p>${line}</p>\n<p><a href="${escapeHtml(url)}">Open the calendar</a></p>`,
    },
  };
}
