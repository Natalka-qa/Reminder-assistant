"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { CalendarCycle } from "@/features/cycle/cycle-marks";
import {
  CYCLE_DAY_WORDS,
  cycleKinds,
  cycleLabel,
  type CycleDayKind,
  type CycleLabel,
} from "@/features/cycle/cycle-view";
import { CycleRing } from "@/components/calendar/cycle-ring";
import { BusyLine } from "@/components/calendar/busy-line";
import { DatesBlock } from "@/components/calendar/any-time-row";
import { DateMark } from "@/components/calendar/date-mark";
import { CalendarHeader } from "@/components/calendar/calendar-header";
import {
  BUSY_LEVEL_WORDS,
  blockTone,
} from "@/features/scheduling/calendar-layout";
import {
  dayNameWithDates,
  type CalendarDay,
} from "@/features/scheduling/calendar-view";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// § 4 — the summary lists this many tasks, then "+N more".
const SUMMARY_LIMIT = 6;

// CALENDAR_V2_UPDATE.md § 4 — Month mode: a grid of busy lines and a
// summary of one day. A client component only for the desktop hover
// preview (the summary follows the pointer or keyboard focus, and returns
// to the selected day when it leaves the grid); a date itself is a link to
// its week with that day selected.
export function MonthCalendar({
  title,
  subtitle,
  days,
  leadingBlanks,
  selected,
  prevHref,
  nextHref,
  today,
  cycle,
  hint,
}: {
  title: string;
  subtitle: string;
  days: CalendarDay[];
  leadingBlanks: number;
  selected: string;
  prevHref: string;
  nextHref: string;
  today: string;
  /** sprint-29-tasks.md S29-03 — null while it's off in Settings. */
  cycle: CalendarCycle | null;
  /** S29-05 — a question about it, from the server. */
  hint: ReactNode;
}) {
  const [previewed, setPreviewed] = useState<string | null>(null);
  const summaryDay =
    days.find((day) => day.date === (previewed ?? selected)) ?? days[0];
  const kinds = useMemo(
    () => cycleKinds(cycle, today, days[0].date, days[days.length - 1].date),
    [cycle, today, days],
  );
  const trailingBlanks = (7 - ((leadingBlanks + days.length) % 7)) % 7;

  return (
    <div className="flex flex-col gap-6">
      <CalendarHeader
        title={title}
        subtitle={subtitle}
        view="month"
        weekHref={`/calendar?date=${selected}`}
        monthHref={`/calendar?view=month&date=${selected}`}
        todayHref="/calendar?view=month"
        prevHref={prevHref}
        nextHref={nextHref}
      />
      {hint}

      {/* Grid 400 + gap 36 + summary 220: side by side from 656px, where
          the summary drops 26px to line up with the first row of dates. */}
      <div className="@container flex flex-wrap items-start gap-9">
        <div
          className="flex min-w-0 flex-[1_1_400px] flex-col gap-3.5"
          onMouseLeave={() => setPreviewed(null)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setPreviewed(null);
            }
          }}
        >
          <div className="grid grid-cols-7">
            {WEEKDAYS.map((weekday) => (
              <span
                key={weekday}
                className="text-calendar-quiet-text pb-2.5 text-center text-[11px] font-semibold tracking-[0.08em] uppercase"
              >
                {weekday}
              </span>
            ))}
            {Array.from({ length: leadingBlanks }, (_, index) => (
              <span
                key={`lead-${index}`}
                aria-hidden
                className="border-border-soft h-[60px] border-t"
              />
            ))}
            {days.map((day) => (
              <MonthCell
                key={day.date}
                day={day}
                selected={day.date === selected}
                onPreview={setPreviewed}
                kind={kinds.get(day.date)}
              />
            ))}
            {Array.from({ length: trailingBlanks }, (_, index) => (
              <span
                key={`trail-${index}`}
                aria-hidden
                className="border-border-soft h-[60px] border-t"
              />
            ))}
          </div>
          <p className="text-calendar-quiet-text text-[12px]">
            The longer the line, the fuller the day. Tap a date to open its
            week.
          </p>
          {kinds.size > 0 && <CycleLegend />}
        </div>

        <DaySummary
          day={summaryDay}
          cycleLabel={cycle && cycleLabel(cycle, summaryDay.date, today)}
        />
      </div>
    </div>
  );
}

const LEGEND: { kind: CycleDayKind; label: string }[] = [
  { kind: "period", label: "Period" },
  { kind: "expected", label: "Expected" },
  { kind: "possible", label: "Possible" },
];

function CycleLegend() {
  return (
    <ul
      aria-label="Cycle marks"
      className="text-calendar-quiet-text flex flex-wrap gap-x-5 gap-y-1 text-[12px]"
    >
      {LEGEND.map(({ kind, label }) => (
        <li key={kind} className="flex items-center gap-2.5 pl-[3px]">
          <span className="relative size-2.5">
            <CycleRing kind={kind} />
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}

function MonthCell({
  day,
  selected,
  onPreview,
  kind,
}: {
  day: CalendarDay;
  selected: boolean;
  onPreview: (date: string) => void;
  kind: CycleDayKind | undefined;
}) {
  const count = day.events.length;
  return (
    <Link
      href={`/calendar?date=${day.date}`}
      aria-label={`${dayNameWithDates(day)} · ${count} ${count === 1 ? "task" : "tasks"} · ${BUSY_LEVEL_WORDS[day.busyLevel]}${kind ? ` · ${CYCLE_DAY_WORDS[kind]}` : ""}${selected ? " · selected" : ""}`}
      onMouseEnter={() => onPreview(day.date)}
      onFocus={() => onPreview(day.date)}
      className="group border-border-soft flex h-[60px] flex-col items-center justify-center gap-1.5 border-t outline-none"
    >
      <span className="relative">
        <CycleRing kind={kind} />
        <span
          className={cn(
            "group-focus-visible:ring-ring relative flex size-8 items-center justify-center rounded-full border text-[15px] tabular-nums group-focus-visible:ring-2",
            selected
              ? "bg-burgundy border-accent-line text-on-accent font-semibold"
              : day.isToday
                ? "border-accent-line text-accent-text font-semibold"
                : day.isPast && kind !== "period"
                  ? "text-calendar-quiet-text border-transparent"
                  : "text-text-primary border-transparent",
          )}
        >
          {day.dayNumber}
          <DateMark dates={day.dates} />
        </span>
      </span>
      <BusyLine level={day.busyLevel} />
    </Link>
  );
}

// § 4 — the previewed (or selected) day: label, counts, its first tasks by
// time, and a way into its week.
function DaySummary({
  day,
  cycleLabel,
}: {
  day: CalendarDay;
  cycleLabel: CycleLabel | null;
}) {
  // Tasks without a time last, as "Any time" (sprint-18-tasks.md п.19).
  const all = [...day.events, ...day.anyTime];
  const shown = all.slice(0, SUMMARY_LIMIT);
  const more = all.length - shown.length;
  return (
    <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-3.5 @min-[656px]:pt-[26px]">
      <div className="flex flex-col gap-1">
        <p className="text-text-primary text-[12px] font-semibold tracking-[0.12em] uppercase">
          {day.label}
        </p>
        <p className="text-calendar-quiet-text text-[12px]">
          {day.countsLabel}
        </p>
      </div>
      {cycleLabel && (
        <p className="text-text-primary text-[14px]">
          {cycleLabel.title}
          {cycleLabel.detail && (
            <span className="text-calendar-quiet-text block text-[12px]">
              {cycleLabel.detail}
            </span>
          )}
        </p>
      )}
      <DatesBlock dates={day.dates} />
      {shown.length > 0 && (
        <ul className="flex flex-col gap-[9px]">
          {shown.map((event) => {
            const tone = blockTone(event);
            return (
              <li
                key={event.occurrenceId}
                className={cn(
                  "flex items-baseline gap-3",
                  tone.closed && "opacity-50",
                )}
              >
                <span
                  className={cn(
                    "w-[54px] flex-none text-[12px] tabular-nums",
                    event.flexibility === "FIXED"
                      ? "text-text-primary font-semibold"
                      : "text-calendar-quiet-text",
                  )}
                >
                  {event.timeLabel}
                </span>
                <span
                  className={cn(
                    "text-text-primary min-w-0 flex-1 truncate text-[14px]",
                    tone.done && "line-through",
                  )}
                >
                  {event.title}
                </span>
              </li>
            );
          })}
          {more > 0 && (
            <li className="text-calendar-quiet-text pl-[66px] text-[12px]">
              +{more} more
            </li>
          )}
        </ul>
      )}
      <Link
        href={`/calendar?date=${day.date}`}
        className="text-accent-text hover:text-accent-text-hover self-start text-[13px] font-semibold transition-colors"
      >
        Open in week →
      </Link>
    </div>
  );
}
