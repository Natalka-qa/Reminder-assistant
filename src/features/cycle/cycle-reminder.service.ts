import "server-only";
import { env } from "@/lib/env";
import { utcToZoned } from "@/lib/date";
import { sendEmail } from "@/lib/email/send-email";
import { openAppButton } from "@/lib/telegram/bot-messages";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { isTelegramEnabled } from "@/lib/telegram/telegram.config";
import { reminderAttempt } from "@/features/important-dates/date-reminder";
import { deliveryCutoff } from "@/features/notifications/notification.constants";
import { reminderChannels } from "@/features/notifications/reminder-channels";
import { cycleReminderMessage } from "./cycle-messages";
import { cycleToRemind } from "./cycle-reminder";
import { cycleRepository } from "./cycle.repository";

const PATH = "/calendar";

/**
 * sprint-29-tasks.md S29-06 — run by /api/cron/send-notifications, the way
 * birthdays are (sendDueDateReminders): the same hours, channels, claim and
 * retries, once a cycle. Returns how many went out.
 */
export async function sendDueCycleReminders(now: Date): Promise<number> {
  const at = deliveryCutoff(now);
  const all = await cycleRepository.findForReminders();
  let sent = 0;
  for (const settings of all) {
    const { user, userId, remindedFor, remindFailures } = settings;
    const local = utcToZoned(at, user.timezone);
    const minutes = local.hour * 60 + local.minute;
    // At night there's no need to read anyone's periods.
    if (
      reminderAttempt({ remindedOn: null, remindFailures: 0 }, "", minutes) ===
      null
    ) {
      continue;
    }
    const cycle = cycleToRemind(
      await cycleRepository.findPeriods(userId),
      settings,
      local.toISODate()!,
    );
    if (cycle === null) continue;
    // Counted by cycle where a birthday's are counted by day.
    const attempt = reminderAttempt(
      { remindedOn: remindedFor, remindFailures },
      cycle,
      minutes,
    );
    if (attempt === null) continue;

    const channels = reminderChannels({
      emailEnabled: user.emailRemindersEnabled,
      telegramLinked: isTelegramEnabled() && Boolean(user.telegramChatId),
      attemptCount: attempt,
    });
    if (channels.retryOn === null) continue;
    const claimed = await cycleRepository.claimReminder(userId, cycle, {
      remindedFor,
      remindFailures,
    });
    if (!claimed) continue;

    const message = cycleReminderMessage(`${env.AUTH_URL}${PATH}`);
    const delivered = { email: false, telegram: false };
    if (channels.telegram && user.telegramChatId) {
      try {
        await sendTelegramMessage(
          user.telegramChatId,
          message.telegram,
          { inline_keyboard: [[openAppButton("Open", env.AUTH_URL, PATH)]] },
          { html: true },
        );
        delivered.telegram = true;
      } catch (error) {
        console.error("telegram calendar reminder failed:", error);
      }
    }
    if (channels.email) {
      const { subject, text, html } = message.email;
      try {
        await sendEmail(user.email, subject, text, html);
        delivered.email = true;
      } catch (error) {
        console.error("email calendar reminder failed:", error);
      }
    }
    if (delivered.email || delivered.telegram) sent += 1;
    if (!delivered[channels.retryOn]) {
      await cycleRepository.markReminderFailed(userId, cycle, attempt + 1);
    }
  }
  return sent;
}
