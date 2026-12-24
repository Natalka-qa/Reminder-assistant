"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PeriodForm } from "@/components/cycle/period-form";
import {
  markPeriodEndAction,
  markPeriodStartAction,
  setDaySignalAction,
} from "@/features/cycle/actions";
import {
  NO_SIGNALS,
  SIGNALS,
  dayMarks,
  signalsSummary,
  type CalendarCycle,
  type Signal,
  type SignalLevel,
} from "@/features/cycle/cycle-marks";
import { cycleLabel, patternsOn } from "@/features/cycle/cycle-view";
import { cn } from "@/lib/utils";

const TEXT_BUTTON =
  "text-rose-tint-text hover:text-text-primary flex min-h-11 items-center text-[13px] font-semibold transition-colors";

type Section = "feel" | "edit";
// The week starts over when a save brings its URL's day from the server
// (calendar/page.tsx), so what was open is kept outside it. Only ever set by
// a click, so the server always renders it closed.
let lastOpen: { date: string; section: Section } | null = null;

// sprint-29-tasks.md S29-02 — the selected day in the calendar: the period
// started or ended here, and how the day felt.
export function CycleDayPanel({
  cycle,
  date,
  today,
}: {
  cycle: CalendarCycle;
  date: string;
  today: string;
}) {
  const label = cycleLabel(cycle, date, today);
  const { period, canStart, canEnd } = dayMarks(
    cycle.periods,
    date,
    today,
    cycle.periodDays,
  );
  const saved = cycle.logs[date] ?? NO_SIGNALS;
  const [signals, setSignals] = useOptimistic(
    saved,
    (current, change: { signal: Signal; level: SignalLevel | null }) => ({
      ...current,
      [change.signal]: change.level,
    }),
  );
  const [open, setOpen] = useState<Section | null>(
    lastOpen?.date === date ? lastOpen.section : null,
  );
  function show(section: Section | null) {
    lastOpen = section && { date, section };
    setOpen(section);
  }
  const [pending, startTransition] = useTransition();
  const editable = period ?? canEnd;
  const summary = signalsSummary(signals);

  const notes = patternsOn(cycle, date, today);

  // Nothing to mark ahead of time: only what's expected.
  if (date > today && !label && notes.length === 0) return null;

  function start() {
    startTransition(async () => {
      const result = await markPeriodStartAction(date);
      if (result.status === "error") toast.error(result.message);
      else toast.success(result.moved ? "Start moved here" : "Start marked");
    });
  }

  function end(id: string) {
    startTransition(async () => {
      const result = await markPeriodEndAction(id, date);
      if (result.status === "error") toast.error(result.message);
      else toast.success("End marked");
    });
  }

  function choose(signal: Signal, level: SignalLevel) {
    const next = signals[signal] === level ? null : level;
    startTransition(async () => {
      setSignals({ signal, level: next });
      const result = await setDaySignalAction(date, signal, next);
      if (result.status === "error") toast.error(result.message);
    });
  }

  return (
    <section
      aria-label="Cycle"
      className="bg-rose-tint border-rose-tint-border flex flex-col gap-1 rounded-[14px] border px-4 pt-3 pb-1"
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <p className="text-text-primary text-[14px]">
          {label?.title ?? "Cycle"}
          {label?.detail && (
            <span className="text-text-secondary block text-[12px]">
              {label.detail}
            </span>
          )}
          {notes.map((note) => (
            <span key={note} className="text-text-secondary block text-[12px]">
              {note}
            </span>
          ))}
        </p>
        {canStart && (
          <Button
            type="button"
            variant="secondary"
            onClick={start}
            disabled={pending}
            className="h-11 px-4 text-[14px]"
          >
            Period started
          </Button>
        )}
        {canEnd && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => end(canEnd.id)}
            disabled={pending}
            className="h-11 px-4 text-[14px]"
          >
            {/* Its end is marked on another day: this moves it. */}
            {canEnd.endedOn === null ? "Period ended" : "Ended this day"}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5">
        {date <= today && (
          <button
            type="button"
            aria-expanded={open === "feel"}
            onClick={() => show(open === "feel" ? null : "feel")}
            className={TEXT_BUTTON}
          >
            How I feel
          </button>
        )}
        {editable && (
          <button
            type="button"
            aria-expanded={open === "edit"}
            onClick={() => show(open === "edit" ? null : "edit")}
            className={TEXT_BUTTON}
          >
            Edit period
          </button>
        )}
        <Link href="/settings/cycle" className={TEXT_BUTTON}>
          History
        </Link>
      </div>

      {open !== "feel" && summary && (
        <p className="text-text-secondary pb-2 text-[13px]">{summary}</p>
      )}
      {open === "feel" && date <= today && (
        <div className="flex flex-col gap-1 pb-2">
          {SIGNALS.map(({ key, label, levels }) => (
            <div
              key={key}
              role="group"
              aria-label={label}
              className="flex items-center gap-2"
            >
              <span className="text-text-secondary w-[70px] shrink-0 text-[13px]">
                {label}
              </span>
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
                {levels.map((name, index) => {
                  const level = (index + 1) as SignalLevel;
                  const on = signals[key] === level;
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => choose(key, level)}
                      className={cn(
                        "rounded-pill focus-visible:border-rose-gold min-h-11 min-w-0 border px-1 text-[13px] transition-colors outline-none",
                        on
                          ? "bg-burgundy border-accent-line text-on-accent font-semibold"
                          : "bg-surface border-border text-text-primary",
                      )}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      {open === "edit" && editable && (
        <div className="pb-3">
          <PeriodForm
            key={`${editable.id}-${editable.startedOn}-${editable.endedOn}`}
            period={editable}
            today={today}
            onDone={() => show(null)}
          />
        </div>
      )}
    </section>
  );
}
