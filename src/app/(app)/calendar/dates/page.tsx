import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { verifySession, getCurrentUser } from "@/lib/auth/dal";
import { zonedNow } from "@/lib/date";
import { formatCalendarDate } from "@/lib/date/calendar-date";
import { importantDateService } from "@/features/important-dates/important-date.service";
import {
  KIND_ICONS,
  daysUntilLabel,
  yearsLabel,
} from "@/features/important-dates/important-date";
import { GroupedRows } from "@/components/ui/grouped-rows";

// sprint-28-tasks.md S28-02 — birthdays, anniversaries and other yearly
// dates, the soonest first. Opened from the Calendar's header.
export default async function ImportantDatesPage() {
  await verifySession();
  const user = await getCurrentUser();
  const today = zonedNow(user?.timezone ?? "UTC").toISODate()!;
  const dates = user
    ? await importantDateService.getUpcoming(user.id, today)
    : [];

  return (
    <div className="flex max-w-[560px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          href="/calendar"
          className="text-accent-text -ml-1 flex min-h-11 items-center gap-1 self-start text-sm font-semibold"
        >
          <ChevronLeft className="size-4" strokeWidth={2} aria-hidden />
          Calendar
        </Link>
        <h1 className="font-display text-[45px] leading-[1] font-light">
          Dates
        </h1>
        <p className="text-tasks-meta text-[15px]">
          Birthdays and anniversaries, every year.
        </p>
      </div>

      {dates.length === 0 ? (
        <div className="bg-surface border-border flex flex-col items-start gap-3 rounded-[18px] border px-5 py-5">
          <p className="text-text-primary text-[15px]">
            Add a birthday or an anniversary once, and be reminded every year.
          </p>
          <Link
            href="/calendar/dates/new"
            className="bg-burgundy rounded-pill text-on-accent flex min-h-11 items-center px-4 text-sm font-semibold"
          >
            Add a date
          </Link>
        </div>
      ) : (
        <section className="flex flex-col gap-3" aria-label="Your dates">
          <Link
            href="/calendar/dates/new"
            className="text-accent-text flex min-h-11 items-center gap-1 self-end px-3 text-sm font-semibold"
          >
            <Plus className="size-4" strokeWidth={2} aria-hidden />
            New date
          </Link>
          <GroupedRows>
            {dates.map(({ id, title, kind, next }) => (
              <Link
                key={id}
                href={`/calendar/dates/${id}`}
                className="hover:bg-tasks-hover border-border-soft flex items-center gap-3 border-b px-5 py-3.5 transition-colors last:border-b-0"
              >
                <span aria-hidden className="text-[20px]">
                  {KIND_ICONS[kind]}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-text-primary text-[15px] break-words">
                    {title}
                  </span>
                  <span className="text-tasks-meta text-[13px]">
                    {[
                      formatCalendarDate(next.date, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      }),
                      yearsLabel(kind, next.years),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span
                  className={
                    next.daysUntil <= 1
                      ? "text-accent-text shrink-0 text-[13px] font-semibold"
                      : "text-tasks-meta shrink-0 text-[13px]"
                  }
                >
                  {daysUntilLabel(next.daysUntil)}
                </span>
                <ChevronRight
                  aria-hidden
                  className="text-text-tertiary size-4 shrink-0"
                  strokeWidth={1.6}
                />
              </Link>
            ))}
          </GroupedRows>
        </section>
      )}
    </div>
  );
}
