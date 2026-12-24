"use client";

import { startTransition, useActionState, useId, useState } from "react";
import type { ImportantDateKind } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ImportantDateFormState } from "@/features/important-dates/actions";
import { KIND_ICONS } from "@/features/important-dates/important-date";
import {
  DATE_TITLE_MAX,
  REMIND_DAYS_BEFORE,
} from "@/lib/validation/important-date";
import { cn } from "@/lib/utils";

// Strings, as typed.
export type ImportantDateFormValues = {
  title: string;
  kind: ImportantDateKind;
  day: string;
  month: string;
  year: string;
  remindDaysBefore: string;
};

const KINDS: { value: ImportantDateKind; label: string }[] = [
  { value: "BIRTHDAY", label: "Birthday" },
  { value: "ANNIVERSARY", label: "Anniversary" },
  { value: "OTHER", label: "Other" },
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const EARLY_OPTIONS = [
  { value: "", label: "No" },
  ...REMIND_DAYS_BEFORE.map((days) => ({
    value: String(days),
    label: days === 1 ? "1 day" : `${days} days`,
  })),
];

const YEAR_LABELS: Record<ImportantDateKind, string> = {
  BIRTHDAY: "Year of birth",
  ANNIVERSARY: "Year it began",
  OTHER: "First year",
};

const FIELDS = ["title", "day", "year"];

// sprint-28-tasks.md S28-02 — new date and edit date.
export function ImportantDateForm({
  action,
  initial,
  submitLabel,
}: {
  action: (
    state: ImportantDateFormState,
    formData: FormData,
  ) => Promise<ImportantDateFormState>;
  initial: ImportantDateFormValues;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {
    status: "idle",
  });
  const [values, setValues] = useState(initial);
  const id = useId();
  const failed = state.status === "error";
  const error = (field: string) =>
    failed && state.field === field ? state.message : undefined;
  const generalError =
    failed && !FIELDS.includes(state.field ?? "") ? state.message : undefined;

  function set<K extends keyof ImportantDateFormValues>(
    key: K,
    value: ImportantDateFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  return (
    <form
      // Not `action={formAction}`: React resets such a form after a failed
      // save, and the month went back to the first one shown while the
      // state still had the chosen one.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="flex flex-col gap-7"
    >
      <Choices
        legend="What it is"
        name="kind"
        options={KINDS.map(({ value, label }) => ({
          value,
          label,
          icon: KIND_ICONS[value],
        }))}
        selected={values.kind}
        onSelect={(value) => set("kind", value as ImportantDateKind)}
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>Name</Label>
        <Input
          id={`${id}-title`}
          name="title"
          value={values.title}
          onChange={(event) => set("title", event.target.value)}
          maxLength={DATE_TITLE_MAX}
          placeholder={
            values.kind === "BIRTHDAY" ? "Whose birthday" : "What to remember"
          }
          aria-invalid={Boolean(error("title")) || undefined}
          aria-describedby={error("title") && `${id}-title-error`}
          required
        />
        <FieldError id={`${id}-title-error`}>{error("title")}</FieldError>
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_7rem] gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-day`}>Day</Label>
            <Input
              id={`${id}-day`}
              name="day"
              inputMode="numeric"
              maxLength={2}
              value={values.day}
              onChange={(event) => set("day", event.target.value)}
              aria-invalid={Boolean(error("day")) || undefined}
              aria-describedby={error("day") && `${id}-day-error`}
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-month`}>Month</Label>
            <select
              id={`${id}-month`}
              name="month"
              value={values.month}
              onChange={(event) => set("month", event.target.value)}
              className="border-input focus-visible:border-rose-gold dark:bg-input/30 h-full w-full min-w-0 rounded-md border bg-transparent px-3 py-3 text-base outline-none md:text-sm"
            >
              {MONTHS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-year`} className="whitespace-nowrap">
              {YEAR_LABELS[values.kind]}
            </Label>
            <Input
              id={`${id}-year`}
              name="year"
              inputMode="numeric"
              maxLength={4}
              placeholder="Optional"
              value={values.year}
              onChange={(event) => set("year", event.target.value)}
              aria-invalid={Boolean(error("year")) || undefined}
              aria-describedby={error("year") && `${id}-year-error`}
            />
          </div>
        </div>
        <FieldError id={`${id}-day-error`}>{error("day")}</FieldError>
        <FieldError id={`${id}-year-error`}>{error("year")}</FieldError>
        {values.day.trim() === "29" && values.month === "2" && (
          <p className="text-tasks-meta text-xs">
            In years without February 29 it falls on the 28th.
          </p>
        )}
      </div>

      <Choices
        legend="Remind me earlier too"
        name="remindDaysBefore"
        hint="On the day itself the reminder comes at 09:00 every year."
        options={EARLY_OPTIONS}
        selected={values.remindDaysBefore}
        onSelect={(value) => set("remindDaysBefore", value)}
      />

      <FieldError>{generalError}</FieldError>

      <Button type="submit" disabled={pending} className="h-[52px]">
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

// Real radio buttons under the chips: arrow keys move between them.
function Choices({
  legend,
  name,
  hint,
  options,
  selected,
  onSelect,
}: {
  legend: string;
  name: string;
  hint?: string;
  options: { value: string; label: string; icon?: string }[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "rounded-pill has-focus-visible:border-rose-gold flex min-h-11 cursor-pointer items-center gap-1.5 border px-3.5 text-sm",
              selected === option.value
                ? "bg-chip-selected-bg border-blue-ring-border text-chip-selected-text"
                : "bg-surface border-border text-text-primary",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={selected === option.value}
              onChange={() => onSelect(option.value)}
              className="sr-only"
            />
            {option.icon && <span aria-hidden>{option.icon}</span>}
            {option.label}
          </label>
        ))}
      </div>
      {hint && <p className="text-tasks-meta mt-2.5 text-xs">{hint}</p>}
    </fieldset>
  );
}

function FieldError({
  id,
  children,
}: {
  id?: string;
  children: React.ReactNode;
}) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="text-overdue-ink text-xs">
      {children}
    </p>
  );
}
