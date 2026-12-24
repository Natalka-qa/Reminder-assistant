import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { verifySession, getCurrentUser } from "@/lib/auth/dal";
import { isTelegramEnabled } from "@/lib/telegram/telegram.config";
import { zonedNow } from "@/lib/date";
import { cycleService } from "@/features/cycle/cycle.service";
import { userService } from "@/features/user/user.service";
import { CycleSettingsForm } from "./cycle-settings-form";

// sprint-29-tasks.md S29-02 — switched on here, off for everyone at first;
// past periods, and deleting all of it.
export default async function CyclePage() {
  await verifySession();
  const user = await getCurrentUser();
  if (!user) return null;
  const [{ settings, periods, hasData, patterns }, profile] = await Promise.all(
    [
      cycleService.getOverview(user.id, user.timezone),
      userService.getProfile(user.id),
    ],
  );

  return (
    <div className="flex max-w-[600px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href="/settings"
          className="text-accent-text -ml-1 flex min-h-11 items-center gap-1 self-start text-sm font-semibold"
        >
          <ChevronLeft className="size-4" strokeWidth={2} aria-hidden />
          Settings
        </Link>
        <h1 className="font-display text-[45px] leading-[1] font-light">
          Cycle
        </h1>
        <p className="text-tasks-meta text-[15px]">
          Mark your period in the calendar. Only you can see it.
        </p>
      </div>
      <CycleSettingsForm
        settings={settings}
        periods={periods}
        hasData={hasData}
        patterns={patterns}
        canRemind={
          Boolean(profile?.emailRemindersEnabled) ||
          (isTelegramEnabled() && Boolean(profile?.telegramChatId))
        }
        today={zonedNow(user.timezone).toISODate()!}
      />
    </div>
  );
}
