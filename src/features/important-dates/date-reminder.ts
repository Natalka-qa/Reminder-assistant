import type { ImportantDateKind } from "@prisma/client";
import { formatCalendarDate, shiftDate } from "@/lib/date/calendar-date";
import { escapeHtml } from "@/lib/telegram/bot-messages";
import { REMIND_DAYS_BEFORE } from "@/lib/validation/important-date";
import {
  KIND_ICONS,
  daysInRange,
  yearsLabel,
  type YearlyDate,
} from "./important-date";

// sprint-28-tasks.md S28-04 — when a yearly date is reminded of, and what
// the message says. No database, no network.

/** 09:00 local time (решение D). */
export const DATE_REMINDER_MINUTES = 9 * 60;
/** Late beats never after an outage — but not at night. */
export const DATE_REMINDER_END_MINUTES = 21 * 60;
/** Tries a day, as for a task's reminder. */
export const DATE_REMINDER_ATTEMPTS = 3;

export type DueDate = {
  daysUntil: number;
  date: string;
  years: number | null;
};

/** What is due on the local day `today`: the day itself, or the early one. */
export function dueOn(
  yearly: YearlyDate & { remindDaysBefore: number | null },
  today: string,
): DueDate | null {
  for (const daysUntil of [0, yearly.remindDaysBefore]) {
    if (daysUntil === null) continue;
    const date = shiftDate(today, daysUntil);
    const [day] = daysInRange(yearly, date, date);
    if (day) return { daysUntil, ...day };
  }
  return null;
}

/** Whether it still has to go out today, and which try this is (0 first). */
export function reminderAttempt(
  sent: { remindedOn: string | null; remindFailures: number },
  today: string,
  nowMinutes: number,
): number | null {
  if (
    nowMinutes < DATE_REMINDER_MINUTES ||
    nowMinutes >= DATE_REMINDER_END_MINUTES
  ) {
    return null;
  }
  if (sent.remindedOn !== today) return 0;
  return sent.remindFailures > 0 && sent.remindFailures < DATE_REMINDER_ATTEMPTS
    ? sent.remindFailures
    : null;
}

/**
 * Saved after 09:00 with a reminder due today: counts as reminded — the
 * person has just typed it in.
 */
export function remindedOnSave(
  yearly: Parameters<typeof dueOn>[0],
  today: string,
  nowMinutes: number,
): { remindedOn?: string; remindFailures?: number } {
  return nowMinutes >= DATE_REMINDER_MINUTES && dueOn(yearly, today)
    ? { remindedOn: today, remindFailures: 0 }
    : {};
}

/**
 * The month and day of every date that may be due somewhere now: from
 * yesterday to tomorrow in UTC covers every zone, and each early reminder
 * looks that much further. February 28 brings the 29th with it.
 */
export function candidateDays(
  utcToday: string,
): { month: number; day: number }[] {
  const days = new Set<string>();
  for (const ahead of [0, ...REMIND_DAYS_BEFORE]) {
    for (const zone of [-1, 0, 1]) {
      const day = shiftDate(utcToday, ahead + zone).slice(5);
      days.add(day);
      if (day === "02-28") days.add("02-29");
    }
  }
  return [...days].map((day) => {
    const [month, dayOfMonth] = day.split("-").map(Number);
    return { month, day: dayOfMonth };
  });
}

const KIND_NAMES: Record<ImportantDateKind, string | null> = {
  BIRTHDAY: "birthday",
  ANNIVERSARY: "anniversary",
  OTHER: null,
};

function whenLabel({ daysUntil, date }: DueDate): string {
  if (daysUntil === 0) return "today";
  const day = formatCalendarDate(date, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return daysUntil === 1 ? `tomorrow, ${day}` : `in ${daysUntil} days, ${day}`;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Telegram (HTML) and email say the same: "Birthday today · Turns 35". */
export function dateReminderMessage(
  { title, kind }: { title: string; kind: ImportantDateKind },
  due: DueDate,
  url: string,
) {
  const icon = KIND_ICONS[kind];
  const when = [KIND_NAMES[kind], whenLabel(due)].filter(Boolean).join(" ");
  const line = [capital(when), yearsLabel(kind, due.years)]
    .filter(Boolean)
    .join(" · ");
  return {
    telegram: `${icon} <b>${escapeHtml(title)}</b>\n${line}`,
    email: {
      subject: `${icon} ${title} — ${when}`,
      text: `${title}\n${line}\n\n${url}`,
      html: `<p>${icon} <strong>${escapeHtml(title)}</strong><br>${line}</p>\n<p><a href="${escapeHtml(url)}">Open the date</a></p>`,
    },
  };
}
