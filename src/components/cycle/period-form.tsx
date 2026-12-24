"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePopover } from "@/components/ui/date-calendar";
import { deletePeriodAction, savePeriodAction } from "@/features/cycle/actions";
import type { PeriodMark } from "@/features/cycle/cycle-marks";
import { formatCalendarDate } from "@/lib/date/calendar-date";
import { cn } from "@/lib/utils";

// sprint-29-tasks.md S29-02 — a period's first and last day: corrected from
// the calendar or Settings → Cycle, or a past one added there.
export function PeriodForm({
  period,
  today,
  onDone,
}: {
  /** Null — a new one. */
  period: PeriodMark | null;
  today: string;
  onDone: () => void;
}) {
  const [startedOn, setStartedOn] = useState(period?.startedOn ?? null);
  const [endedOn, setEndedOn] = useState(period?.endedOn ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    if (startedOn === null) {
      setError("Choose the first day.");
      return;
    }
    startTransition(async () => {
      const result = await savePeriodAction(period?.id ?? null, {
        startedOn,
        endedOn,
      });
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      toast.success(period ? "Period updated" : "Period added");
      onDone();
    });
  }

  function remove() {
    if (!period) return;
    startTransition(async () => {
      const result = await deletePeriodAction(period.id);
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      toast.success("Period deleted");
      onDone();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <DayField
          label="First day"
          value={startedOn}
          today={today}
          empty="Choose"
          onChange={(date) => {
            setStartedOn(date);
            setError(null);
          }}
        />
        <DayField
          label="Last day"
          value={endedOn}
          today={today}
          empty="Not marked"
          opensAt={startedOn}
          onChange={(date) => {
            setEndedOn(date);
            setError(null);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-overdue-ink text-xs">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          onClick={save}
          disabled={pending}
          className="h-11 px-5"
        >
          Save
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onDone}
          disabled={pending}
          className="h-11 px-4"
        >
          Cancel
        </Button>
        {endedOn !== null && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setEndedOn(null)}
            disabled={pending}
            className="h-11 px-4"
          >
            Clear last day
          </Button>
        )}
        {period && (
          <Button
            type="button"
            variant="ghost"
            onClick={remove}
            disabled={pending}
            className="text-overdue-ink h-11 px-4"
          >
            Delete
          </Button>
        )}
      </div>
    </div>
  );
}

function DayField({
  label,
  value,
  today,
  empty,
  opensAt,
  onChange,
}: {
  label: string;
  value: string | null;
  today: string;
  empty: string;
  /** The month shown first while nothing is chosen. */
  opensAt?: string | null;
  onChange: (date: string) => void;
}) {
  const text = value
    ? formatCalendarDate(value, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : empty;
  return (
    <div className="border-border bg-surface has-focus-visible:border-rose-gold relative flex min-h-[56px] flex-col justify-center gap-0.5 rounded-[10px] border px-3">
      <span className="text-text-secondary text-xs">{label}</span>
      <span
        className={cn(
          "text-[15px]",
          value ? "text-text-primary" : "text-text-secondary",
        )}
      >
        {text}
      </span>
      <DatePopover
        // The grid opens on the chosen day; remade when that changes.
        key={value ?? opensAt ?? today}
        value={value ?? opensAt ?? today}
        today={today}
        ariaLabel={`${label}: ${text}`}
        onChange={onChange}
      />
    </div>
  );
}
