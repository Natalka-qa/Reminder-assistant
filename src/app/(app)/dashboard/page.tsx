import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { verifySession, getCurrentUser } from "@/lib/auth/dal";
import { formatDateInZone, formatTimeInZone, zonedNow } from "@/lib/date";
import { dashboardService } from "@/features/scheduling/dashboard.service";
import { calendarService } from "@/features/scheduling/calendar.service";
import { userService } from "@/features/user/user.service";
import { displayName } from "@/features/user/display-name";
import { analyticsService } from "@/features/analytics/analytics.service";
import { notificationService } from "@/features/notifications/notification.service";
import { isActionableOccurrenceStatus } from "@/features/scheduling/occurrence-status";
import { AtmosphereBackground } from "@/components/dashboard/atmosphere-background";
import { SkyScene } from "@/components/dashboard/sky-scene";
import { AssistantMark } from "@/components/dashboard/assistant-mark";
import { EmptyState } from "@/components/ui/empty-state";
import { RollingNumber } from "@/components/ui/rolling-number";
import { cn } from "@/lib/utils";
import { adventLine, seasonFor } from "@/components/seasonal/december/season";
import {
  BrassStar,
  DecemberHeaderArt,
  DecemberRule,
} from "@/components/seasonal/december/header-art";
import { DecemberBottomScene } from "@/components/seasonal/december/bottom-scene";
import { DecemberEmptyState } from "@/components/seasonal/december/empty-state";
import { TaskExamples } from "@/components/dashboard/task-examples";
import { exampleLanguage, taskExamples } from "@/features/onboarding/examples";
import { DueNotificationsToast } from "@/components/notifications/due-notifications-toast";
import { habitService } from "@/features/habits/habit.service";
import { checklistService } from "@/features/checklists/checklist.service";
import { importantDateService } from "@/features/important-dates/important-date.service";
import { TodayDates } from "@/components/important-dates/today-dates";
import { CycleHintSlot } from "@/components/cycle/cycle-hint-slot";
import { PinnedLists } from "@/components/checklists/pinned-lists";
import { GroupedRows, GroupedRow } from "@/components/ui/grouped-rows";
import { DailyStrip } from "@/components/habits/daily-strip";
import { HabitInviteCard } from "@/components/habits/habit-invite-card";
import {
  HABIT_INVITE_COOKIE,
  habitInvite,
  isInviteHidden,
} from "@/features/habits/habit-invite";
import {
  HomeAssistant,
  HomeAssistantWithBusy,
  HomeDay,
  HomeDayWithBusy,
  type HomeDayProps,
} from "./home-day";

type TimeOfDay = "morning" | "afternoon" | "evening" | "night";

function getTimeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

const GREETINGS: Record<TimeOfDay, string> = {
  morning: "Good morning,",
  afternoon: "Good afternoon,",
  evening: "Good evening,",
  night: "Still up,",
};

// HOME_V2_UPDATE.md / CLAUDE_CODE_PROMPT.md — "Home v2 (Atmosphere)". Only
// this screen changed; Calendar, Tasks, Task detail, Settings etc. keep
// their v1 (Phase 5/6) treatment. See the sibling dashboard components
// (up-next.tsx, day-timeline.tsx, overdue-row.tsx, suggestion-card.tsx,
// assistant-insight.tsx, sky-scene.tsx, assistant-mark.tsx) for the
// per-piece notes on where this substitutes a real destination for a
// screen the spec references that was never built (Assistant, a
// standalone Conflict route).
export default async function DashboardPage() {
  await verifySession();
  const user = await getCurrentUser();
  const timezone = user?.timezone ?? "UTC";
  const now = zonedNow(timezone);
  // DECEMBER_EDITION_SPEC.md §5 — Home's header and bottom in the edition.
  const december = seasonFor(user) === "december";
  const dateLine = formatDateInZone(
    now.toJSDate(),
    timezone,
    december ? "ccc, d LLLL" : "cccc, LLLL d",
  );
  const advent = december ? adventLine(new Date(), timezone) : null;
  const timeOfDay = getTimeOfDay(now.hour);
  const greetingName = displayName(user?.name, user?.email);

  // Lazy delivery trigger — the primary channel for timely reminders, since
  // Vercel Cron can't be relied on for sub-daily frequency on the Hobby plan
  // (see "Расхождения" п.5 in sprint-6-tasks.md). Runs before the queries
  // below so a just-sent notification's occurrence still reflects its
  // current (unrelated) status in this same render.
  const dueNotifications = user
    ? await notificationService.sendDueNotifications(new Date(), {
        userId: user.id,
      })
    : [];

  // S12-06 — the user's hours come along with the day's tasks, for where
  // "A small suggestion" may move one. S13-05 — so do the last 30 days'
  // patterns, one narrow query, for the insight card's last sentence.
  // sprint-21-tasks.md п.7 — and today's habits, for the strip.
  // sprint-25-tasks.md решение 2–3 — the pinned lists and the week's
  // percent for the Progress card.
  const [
    todayTasks,
    overdueTasks,
    preferences,
    patterns,
    daily,
    pinnedLists,
    week,
    todayDates,
  ] = user
    ? await Promise.all([
        dashboardService.getTodayTasks(user.id, timezone),
        dashboardService.getOverdueTasks(user.id, timezone),
        userService.getSchedulePreferences(user.id),
        analyticsService.getBehaviorPatterns(user.id, timezone),
        habitService.getDaily(user.id, timezone, new Date()),
        checklistService.getPinned(user.id),
        analyticsService.getRecentActivity(user.id, timezone),
        importantDateService.getBetween(
          user.id,
          now.toISODate()!,
          now.toISODate()!,
        ),
      ])
    : [[], [], null, null, null, [], null, []];

  const snoozedIds = [...todayTasks, ...overdueTasks]
    .filter((occurrence) => occurrence.status === "SNOOZED")
    .map((occurrence) => occurrence.id);
  const nextReminderTimes =
    await notificationService.findNextReminderTimes(snoozedIds);
  const nextReminderLabels = new Map(
    [...nextReminderTimes].map(([occurrenceId, sendAt]) => [
      occurrenceId,
      `${formatDateInZone(sendAt, timezone, "LLL d")} ${formatTimeInZone(sendAt, timezone)}`,
    ]),
  );

  const openCount = todayTasks.filter((o) =>
    isActionableOccurrenceStatus(o.status),
  ).length;
  const isEmpty = todayTasks.length === 0 && overdueTasks.length === 0;

  // sprint-17-tasks.md S17-04 — today's Google busy time, started now and
  // not awaited: the day below renders without it first (п.5).
  const dayStart = now.startOf("day");
  const busy =
    user && !isEmpty
      ? calendarService.getBusyBetween(
          user.id,
          dayStart.toJSDate(),
          dayStart.plus({ days: 1 }).toJSDate(),
        )
      : null;
  const dayProps: HomeDayProps = {
    todayTasks,
    overdueTasks,
    preferences,
    patterns,
    nextReminderLabels,
    timezone,
    now,
  };

  const assistantProps = {
    todayTasks,
    overdueTasks,
    patterns,
    timezone,
    now,
    habitsLeft: daily?.items.filter((item) => !item.met).length ?? 0,
    seed: user?.id ?? "",
    december,
  };

  return (
    <div className="flex flex-col gap-[30px]">
      <DueNotificationsToast notifications={dueNotifications} />

      <div
        className={cn(
          "relative flex min-h-[150px] flex-col gap-[5px]",
          december && "pt-16 md:pt-10",
        )}
      >
        <AtmosphereBackground />
        {december ? <DecemberHeaderArt /> : <SkyScene timeOfDay={timeOfDay} />}

        <div className="relative flex items-center gap-[9px]">
          {december ? (
            <BrassStar size={14} />
          ) : (
            <AssistantMark tone="personal" />
          )}
          <span className="text-text-secondary text-[15px]">
            {greetingName ? GREETINGS[timeOfDay] : "Your day"}
          </span>
        </div>
        {/* 2026-10-08 — the name, or the email's first word; with neither,
            the greeting itself is the big line (never "there"). */}
        <p className="font-display relative text-[56px] leading-[1.02] font-light tracking-[-0.015em]">
          {greetingName ?? GREETINGS[timeOfDay].replace(/,$/, "")}
        </p>
        {december && <DecemberRule />}
        {/* December: no "·" between the parts, each kept whole (spec §5.1). */}
        <div
          className={cn(
            "relative mt-2.5 flex flex-wrap items-center",
            december ? "gap-x-[18px] gap-y-1.5 *:whitespace-nowrap" : "gap-2.5",
          )}
        >
          <span className="text-text-secondary text-sm">{dateLine}</span>
          {!december && (
            <span className="bg-border-medium rounded-pill size-[3px]" />
          )}
          <span className="text-text-secondary text-sm">
            <RollingNumber value={openCount} /> thing
            {openCount === 1 ? "" : "s"} today
          </span>
          {overdueTasks.length > 0 && (
            <>
              {!december && (
                <span className="bg-border-medium rounded-pill size-[3px]" />
              )}
              <a
                href="#overdue"
                className="text-overdue-ink border-home-overdue-underline border-b text-sm"
              >
                <RollingNumber value={overdueTasks.length} /> overdue
              </a>
            </>
          )}
        </div>
        {advent && (
          <p className="font-display relative mt-0.5 text-[17px] text-(--x-brass-text) italic">
            {advent}
          </p>
        )}
      </div>

      {/* backlog.md (2026-10-07) — the assistant first, right under the
          greeting, on empty days too; then the habits (sprint-21 п.7),
          above the day and above the empty state alike. */}
      {user &&
        (busy ? (
          <Suspense fallback={<HomeAssistant {...assistantProps} />}>
            <HomeAssistantWithBusy {...assistantProps} busy={busy} />
          </Suspense>
        ) : (
          <HomeAssistant {...assistantProps} />
        ))}
      {/* sprint-29-tasks.md S29-05 — may ask Google for a free day, so the
          page doesn't wait for it. */}
      {user && (
        <Suspense fallback={null}>
          <CycleHintSlot userId={user.id} timezone={timezone} />
        </Suspense>
      )}
      <TodayDates dates={todayDates} />
      {daily && <DailyStrip key={daily.today} daily={daily} />}
      {/* No habit yet: an invitation instead (backlog.md, 2026-10-07);
          after "Not now", one line (2026-10-08). */}
      {user && daily && !daily.hasHabits && (
        <HabitInviteCard
          invite={habitInvite(user.id, daily.today)}
          today={daily.today}
          initiallyFolded={isInviteHidden(
            (await cookies()).get(HABIT_INVITE_COOKIE)?.value,
            daily.today,
          )}
        />
      )}

      <PinnedLists lists={pinnedLists} />

      {isEmpty ? (
        <>
          {december ? (
            <DecemberEmptyState
              title={
                timeOfDay === "evening" || timeOfDay === "night"
                  ? "Nothing planned for tonight."
                  : "Nothing planned for today."
              }
              ctaHref="/tasks/new"
            />
          ) : (
            <EmptyState
              title="Nothing planned yet."
              body="A quiet day. Enjoy it."
              ctaLabel="Add a task"
              ctaHref="/tasks/new"
            />
          )}
          <TaskExamples
            examples={taskExamples(
              exampleLanguage((await headers()).get("accept-language")),
            )}
          />
        </>
      ) : busy ? (
        <Suspense
          fallback={<HomeDay {...dayProps} busy={null} waitingForGoogle />}
        >
          <HomeDayWithBusy {...dayProps} busy={busy} />
        </Suspense>
      ) : (
        <HomeDay {...dayProps} busy={null} />
      )}

      {/* sprint-25-tasks.md решение 2 — on the phone Progress left the
          bottom nav for Lists; this row leads there. The desktop sidebar
          still has it. */}
      {user && (
        <div className="md:hidden">
          <GroupedRows>
            <GroupedRow
              label="Progress"
              hint="Habits and the last 7 days"
              value={
                week?.percent == null ? undefined : `${week.percent}% done`
              }
              href="/progress"
            />
          </GroupedRows>
        </div>
      )}

      {/* DECEMBER_EDITION_SPEC.md §5.4 — the still life, phone only. */}
      {december && <DecemberBottomScene dark={!isEmpty} />}
    </div>
  );
}
