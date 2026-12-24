import type { DateOnDay } from "@/features/important-dates/important-date";

// sprint-28-tasks.md S28-03 — a small 🎂 at a date's corner, in the week's
// strip and the month's grid. The first one's icon only; the names are in
// the day's label. The parent is `relative`.
export function DateMark({ dates }: { dates: DateOnDay[] }) {
  if (dates.length === 0) return null;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute -top-1 -right-2 text-[11px] leading-none"
    >
      {dates[0].icon}
    </span>
  );
}
