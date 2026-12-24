import "server-only";
import { env } from "@/lib/env";
import { utcToZoned } from "@/lib/date";
import { sendEmail } from "@/lib/email/send-email";
import { openAppButton } from "@/lib/telegram/bot-messages";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { isTelegramEnabled } from "@/lib/telegram/telegram.config";
import { deliveryCutoff } from "@/features/notifications/notification.constants";
import { reminderChannels } from "@/features/notifications/reminder-channels";
import {
  candidateDays,
  dateReminderMessage,
  dueOn,
  reminderAttempt,
} from "./date-reminder";
import { importantDateRepository } from "./important-date.repository";

/**
 * sprint-28-tasks.md S28-04 — run by /api/cron/send-notifications after the
 * tasks' reminders. The same channels and retries as theirs
 * (reminderChannels): email if it's on, with one try at Telegram beside it;
 * Telegram alone otherwise; with neither, Home shows the day. Each date is
 * claimed first, so two runs at once send one message. Returns how many
 * went out.
 */
export async function sendDueDateReminders(now: Date): Promise<number> {
  // A minute early, like the summaries.
  const at = deliveryCutoff(now);
  const dates = await importantDateRepository.findForReminders(
    candidateDays(at.toISOString().slice(0, 10)),
  );
  let sent = 0;
  for (const date of dates) {
    const { user } = date;
    const local = utcToZoned(at, user.timezone);
    const today = local.toISODate()!;
    const attempt = reminderAttempt(
      date,
      today,
      local.hour * 60 + local.minute,
    );
    const due = dueOn(date, today);
    if (attempt === null || !due) continue;

    const channels = reminderChannels({
      emailEnabled: user.emailRemindersEnabled,
      telegramLinked: isTelegramEnabled() && Boolean(user.telegramChatId),
      attemptCount: attempt,
    });
    if (channels.retryOn === null) continue;
    const { remindedOn, remindFailures } = date;
    const claimed = await importantDateRepository.claimReminder(
      date.id,
      today,
      { remindedOn, remindFailures },
    );
    if (!claimed) continue;

    const path = `/calendar/dates/${date.id}`;
    const message = dateReminderMessage(date, due, `${env.AUTH_URL}${path}`);
    const delivered = { email: false, telegram: false };
    if (channels.telegram && user.telegramChatId) {
      try {
        await sendTelegramMessage(
          user.telegramChatId,
          message.telegram,
          { inline_keyboard: [[openAppButton("Open", env.AUTH_URL, path)]] },
          { html: true },
        );
        delivered.telegram = true;
      } catch (error) {
        console.error("telegram date reminder failed:", error);
      }
    }
    if (channels.email) {
      const { subject, text, html } = message.email;
      try {
        await sendEmail(user.email, subject, text, html);
        delivered.email = true;
      } catch (error) {
        console.error("email date reminder failed:", error);
      }
    }
    if (delivered.email || delivered.telegram) sent += 1;
    if (!delivered[channels.retryOn]) {
      await importantDateRepository.markReminderFailed(
        date.id,
        today,
        attempt + 1,
      );
    }
  }
  return sent;
}
