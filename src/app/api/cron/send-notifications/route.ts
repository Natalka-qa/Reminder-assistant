import { notificationService } from "@/features/notifications/notification.service";
import { cronReminderCutoff } from "@/features/notifications/notification.constants";
import {
  sendDueHabitReminders,
  sendDueSummaries,
} from "@/features/telegram/telegram-summary.service";
import { sendDueDateReminders } from "@/features/important-dates/date-reminder.service";
import { sendDueCycleReminders } from "@/features/cycle/cycle-reminder.service";
import { env } from "@/lib/env";
import { withConnectionRetry } from "@/lib/db/connection-error";

// An external scheduler (cron-job.org) hits this every 5 minutes, since the
// Vercel Hobby plan only allows daily crons; a manual/local call
// needs the same bearer token. Not a user-facing endpoint — no session,
// just the shared secret. Backstop for the dashboard-load lazy trigger
// (S6-11), which is the primary delivery channel — see "Расхождения" п.5 in
// sprint-6-tasks.md.
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (authorization !== `Bearer ${env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const now = new Date();
    // 2026-11-12 — once more if the sleeping database didn't answer in
    // time; a claimed reminder isn't sent twice (claim()). Reminders due
    // before the next run go now (cronReminderCutoff), not late.
    const sent = await withConnectionRetry(() =>
      notificationService.sendDueNotifications(now, {
        dueBy: cronReminderCutoff(now),
      }),
    );
    // sprint-15-tasks.md S15-11 — the morning summary rides on this same
    // 5-minute run (Hobby allows only daily crons in vercel.json). Its own
    // try/catch: a failure there never touches the reminders above.
    let summaries = 0;
    try {
      summaries = await sendDueSummaries(now);
    } catch (error) {
      console.error("telegram summaries failed:", error);
    }
    // sprint-21-tasks.md п.10 — the evening habit reminder, the same way.
    let habitReminders = 0;
    try {
      habitReminders = await sendDueHabitReminders(now);
    } catch (error) {
      console.error("telegram habit reminders failed:", error);
    }
    // sprint-28-tasks.md S28-04 — birthdays and anniversaries, likewise.
    let dateReminders = 0;
    try {
      dateReminders = await sendDueDateReminders(now);
    } catch (error) {
      console.error("date reminders failed:", error);
    }
    // sprint-29-tasks.md S29-06 — the cycle's, for those who asked.
    let cycleReminders = 0;
    try {
      cycleReminders = await sendDueCycleReminders(now);
    } catch (error) {
      console.error("cycle reminders failed:", error);
    }
    return Response.json({
      sent: sent.length,
      summaries,
      habitReminders,
      dateReminders,
      cycleReminders,
    });
  } catch (error) {
    console.error("send-notifications cron failed:", error);
    return Response.json(
      { error: "Failed to send notifications." },
      { status: 500 },
    );
  }
}
