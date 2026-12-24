"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronRight, Plus, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { GroupedRow, GroupedRows } from "@/components/ui/grouped-rows";
import { SectionLabel } from "@/components/ui/section-label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SwitchTrack } from "@/components/ui/switch-track";
import { Input } from "@/components/ui/input";
import { ACTIVITY_GROUPS } from "@/features/cycle/cycle-activities";
import { PeriodForm } from "@/components/cycle/period-form";
import {
  deleteCycleDataAction,
  saveCycleSettingsAction,
} from "@/features/cycle/actions";
import {
  patternText,
  type CyclePattern,
} from "@/features/cycle/cycle-patterns";
import type { PeriodMark } from "@/features/cycle/cycle-marks";
import { daysBetween, formatCalendarDate } from "@/lib/date/calendar-date";
import {
  CUSTOM_WORD_MAX,
  CYCLE_DAYS_MAX,
  CYCLE_DAYS_MIN,
  PERIOD_DAYS_MAX,
  PERIOD_DAYS_MIN,
  type CycleSettingsInput,
} from "@/lib/validation/cycle";

function periodLabel({ startedOn, endedOn }: PeriodMark): string {
  const day = (date: string) =>
    formatCalendarDate(date, { month: "short", day: "numeric" });
  return endedOn && endedOn !== startedOn
    ? `${day(startedOn)} – ${day(endedOn)}`
    : day(startedOn);
}

function periodHint({ startedOn, endedOn }: PeriodMark): string {
  const days = endedOn ? daysBetween(startedOn, endedOn) + 1 : null;
  return [
    startedOn.slice(0, 4),
    days === null ? "End not marked" : days === 1 ? "1 day" : `${days} days`,
  ].join(" · ");
}

export function CycleSettingsForm({
  settings,
  periods,
  hasData,
  patterns,
  canRemind,
  today,
}: {
  settings: CycleSettingsInput;
  /** The newest first. */
  periods: PeriodMark[];
  /** Ever switched on, so there may be something to delete. */
  hasData: boolean;
  patterns: CyclePattern[];
  /** By email or in Telegram. */
  canRemind: boolean;
  today: string;
}) {
  const [shown, setShown] = useOptimistic(settings);
  // A period's id, "new", or none.
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: CycleSettingsInput) {
    startTransition(async () => {
      setShown(next);
      const result = await saveCycleSettingsAction(next);
      if (result.status === "error") toast.error(result.message);
    });
  }

  function deleteAll() {
    startTransition(async () => {
      const result = await deleteCycleDataAction();
      if (result.status === "error") toast.error(result.message);
      else {
        setEditing(null);
        toast.success("Cycle data deleted");
      }
    });
  }

  return (
    <>
      <GroupedRows>
        <button
          type="button"
          role="switch"
          aria-checked={shown.enabled}
          disabled={pending}
          onClick={() => save({ ...shown, enabled: !shown.enabled })}
          className="border-border-soft flex w-full items-center justify-between gap-3 border-b px-5 py-[17px] text-left last:border-b-0"
        >
          <span className="flex flex-col gap-0.5">
            <span className="text-text-primary text-[15px]">
              Show in the calendar
            </span>
            <span className="text-placeholder-text text-xs">
              Turning it off keeps what you marked
            </span>
          </span>
          <SwitchTrack checked={shown.enabled} />
        </button>
        {/* S29-06 */}
        {shown.enabled && (
          <button
            type="button"
            role="switch"
            aria-checked={shown.remindAhead}
            disabled={pending}
            onClick={() => save({ ...shown, remindAhead: !shown.remindAhead })}
            className="border-border-soft flex w-full items-center justify-between gap-3 border-b px-5 py-[17px] text-left last:border-b-0"
          >
            <span className="flex flex-col gap-0.5">
              <span className="text-text-primary text-[15px]">
                Remind me 2 days before
              </span>
              <span className="text-placeholder-text text-xs">
                {canRemind
                  ? "The message only says to look at your calendar"
                  : "Turn on email reminders or connect Telegram in Settings to get it"}
              </span>
            </span>
            <SwitchTrack checked={shown.remindAhead} />
          </button>
        )}
        {shown.enabled && (
          <GroupedRow
            label="Usual cycle"
            hint="From one start to the next"
            value={
              <DaysSelect
                ariaLabel="Usual cycle"
                value={shown.cycleDays}
                min={CYCLE_DAYS_MIN}
                max={CYCLE_DAYS_MAX}
                onChange={(cycleDays) => save({ ...shown, cycleDays })}
              />
            }
          />
        )}
        {shown.enabled && (
          <GroupedRow
            label="Usual period"
            hint="How long it lasts"
            value={
              <DaysSelect
                ariaLabel="Usual period"
                value={shown.periodDays}
                min={PERIOD_DAYS_MIN}
                max={PERIOD_DAYS_MAX}
                onChange={(periodDays) => save({ ...shown, periodDays })}
              />
            }
          />
        )}
      </GroupedRows>

      {shown.enabled && (
        <section className="flex flex-col gap-3" aria-label="Your periods">
          <div className="flex items-center justify-between gap-3">
            <SectionLabel>Your periods</SectionLabel>
            <button
              type="button"
              aria-expanded={editing === "new"}
              onClick={() => setEditing(editing === "new" ? null : "new")}
              className="text-accent-text flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              <Plus className="size-4" strokeWidth={2} aria-hidden />
              Add a past one
            </button>
          </div>
          {editing === "new" && (
            <div className="bg-surface border-border rounded-[18px] border p-5">
              <PeriodForm
                period={null}
                today={today}
                onDone={() => setEditing(null)}
              />
            </div>
          )}
          {periods.length === 0 ? (
            <p className="text-text-secondary text-[14px]">
              Nothing marked yet. If you remember past ones, add them: three or
              four are enough to learn from. New ones you mark in the{" "}
              <Link href="/calendar" className="text-accent-text font-semibold">
                Calendar
              </Link>
              .
            </p>
          ) : (
            <GroupedRows>
              {periods.map((period) => (
                <div
                  key={period.id}
                  className="border-border-soft border-b last:border-b-0"
                >
                  <button
                    type="button"
                    aria-expanded={editing === period.id}
                    onClick={() =>
                      setEditing(editing === period.id ? null : period.id)
                    }
                    className="hover:bg-tasks-hover flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="text-text-primary text-[15px]">
                        {periodLabel(period)}
                      </span>
                      <span className="text-tasks-meta text-[13px]">
                        {periodHint(period)}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="text-text-tertiary size-4 shrink-0"
                      strokeWidth={1.6}
                    />
                  </button>
                  {editing === period.id && (
                    <div className="px-5 pt-1 pb-5">
                      <PeriodForm
                        period={period}
                        today={today}
                        onDone={() => setEditing(null)}
                      />
                    </div>
                  )}
                </div>
              ))}
            </GroupedRows>
          )}
        </section>
      )}

      {/* S29-05 */}
      {shown.enabled && (
        <section className="flex flex-col gap-3" aria-label="Patterns">
          <SectionLabel>Patterns</SectionLabel>
          {patterns.length === 0 ? (
            <p className="text-text-secondary text-[14px]">
              Nothing repeats clearly yet. Mark how you feel in the calendar: a
              pattern shows up here once it has come back in three cycles.
            </p>
          ) : (
            <GroupedRows>
              {patterns.map((pattern) => (
                <div
                  key={pattern.key}
                  className="border-border-soft flex flex-col gap-0.5 border-b px-5 py-3.5 last:border-b-0"
                >
                  <span className="text-text-primary text-[15px]">
                    {patternText(pattern)}
                  </span>
                  <span className="text-placeholder-text text-xs">
                    In {pattern.hits} of {pattern.cycles} cycles
                  </span>
                </div>
              ))}
            </GroupedRows>
          )}
        </section>
      )}

      {shown.enabled && (
        <WarnAbout
          groups={shown.activityGroups}
          words={shown.customWords}
          pending={pending}
          onChange={(change) => save({ ...shown, ...change })}
        />
      )}

      {hasData && (
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                variant="ghost"
                className="text-overdue-ink h-11 self-start px-5"
              />
            }
            disabled={pending}
          >
            Delete all cycle data
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete all cycle data?</AlertDialogTitle>
              <AlertDialogDescription>
                Every period and everything about how you felt is deleted for
                good, and Cycle is turned off.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={pending}
                onClick={deleteAll}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

// S29-04 — which tasks are asked about when they land on likely days.
function WarnAbout({
  groups,
  words,
  pending,
  onChange,
}: {
  groups: CycleSettingsInput["activityGroups"];
  words: string[];
  pending: boolean;
  onChange: (
    change: Partial<Pick<CycleSettingsInput, "activityGroups" | "customWords">>,
  ) => void;
}) {
  const [word, setWord] = useState("");

  function add() {
    const next = word.trim();
    if (!next) return;
    setWord("");
    const known = words.some(
      (other) => other.toLowerCase() === next.toLowerCase(),
    );
    if (!known) onChange({ customWords: [...words, next] });
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Warn me about">
      <div className="flex flex-col gap-1">
        <SectionLabel>Warn me about</SectionLabel>
        <p className="text-text-secondary text-[14px]">
          When one of these is planned for days your period is likely, I ask
          first and offer another day.
        </p>
      </div>
      <GroupedRows>
        {ACTIVITY_GROUPS.map(({ key, label, hint }) => {
          const on = groups.includes(key);
          return (
            <button
              key={key}
              type="button"
              role="switch"
              aria-checked={on}
              disabled={pending}
              onClick={() =>
                onChange({
                  activityGroups: on
                    ? groups.filter((group) => group !== key)
                    : [...groups, key],
                })
              }
              className="border-border-soft flex w-full items-center justify-between gap-3 border-b px-5 py-3.5 text-left last:border-b-0"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-text-primary text-[15px]">{label}</span>
                <span className="text-placeholder-text text-xs">{hint}</span>
              </span>
              <SwitchTrack checked={on} />
            </button>
          );
        })}
      </GroupedRows>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
        className="flex items-center gap-2"
      >
        <Input
          aria-label="Your own word"
          placeholder="Your own word, like pilates"
          value={word}
          maxLength={CUSTOM_WORD_MAX}
          onChange={(event) => setWord(event.target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={pending || word.trim().length < 2}
          className="h-11 px-4"
        >
          Add
        </Button>
      </form>
      {words.length > 0 && (
        <ul aria-label="Your own words" className="flex flex-wrap gap-2">
          {words.map((own) => (
            <li
              key={own}
              className="rounded-pill bg-surface border-border text-text-primary flex min-h-11 items-center border pl-4 text-sm"
            >
              {own}
              <button
                type="button"
                aria-label={`Remove ${own}`}
                disabled={pending}
                onClick={() =>
                  onChange({
                    customWords: words.filter((other) => other !== own),
                  })
                }
                className="text-text-secondary flex size-11 items-center justify-center"
              >
                <X className="size-4" strokeWidth={1.8} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DaysSelect({
  ariaLabel,
  value,
  min,
  max,
  onChange,
}: {
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  onChange: (days: number) => void;
}) {
  return (
    <Select
      value={String(value)}
      onValueChange={(next) => next !== null && onChange(Number(next))}
    >
      <SelectTrigger aria-label={ariaLabel} variant="inline">
        <SelectValue>{(raw: string) => `${raw} days`}</SelectValue>
      </SelectTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        align="end"
        className="max-h-[min(18rem,var(--available-height))]"
      >
        {Array.from({ length: max - min + 1 }, (_, index) => (
          <SelectItem key={min + index} value={String(min + index)}>
            {min + index} days
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
