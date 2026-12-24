import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { GroupedRows } from "@/components/ui/grouped-rows";
import type { DateOnDay } from "@/features/important-dates/important-date";

// sprint-28-tasks.md S28-03 — today's birthdays and anniversaries on Home;
// nothing on other days.
export function TodayDates({ dates }: { dates: DateOnDay[] }) {
  if (dates.length === 0) return null;
  return (
    <section aria-label="Today's dates">
      <GroupedRows>
        {dates.map((date) => (
          <Link
            key={date.id}
            href={date.href}
            className="border-border-soft hover:bg-tasks-hover flex items-center gap-3 border-b px-5 py-[15px] transition-colors last:border-b-0"
          >
            <span aria-hidden className="w-6 shrink-0 text-center text-[18px]">
              {date.icon}
            </span>
            <span className="text-text-primary min-w-0 flex-1 text-[15px] break-words">
              {date.title}
            </span>
            <span className="text-text-secondary shrink-0 text-[15px]">
              {date.years ?? "Today"}
            </span>
            <ChevronRight
              aria-hidden
              className="text-text-secondary size-4 shrink-0"
              strokeWidth={1.6}
            />
          </Link>
        ))}
      </GroupedRows>
    </section>
  );
}
