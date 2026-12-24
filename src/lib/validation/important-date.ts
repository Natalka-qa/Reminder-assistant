import { z } from "zod";
import { isRealYearlyDate } from "@/features/important-dates/important-date";

// sprint-28-tasks.md S28-02 — a yearly date as the form sends it.

export const DATE_TITLE_MAX = 60;
export const DATE_YEAR_MIN = 1900;
export const DATE_YEAR_MAX = 2100;
/** Решение D — how many days ahead one more reminder may come. */
export const REMIND_DAYS_BEFORE = [1, 3, 7] as const;

const emptyToNull = (value: unknown) =>
  value === "" || value === undefined ? null : value;

const YEAR_MESSAGE = `Enter a year from ${DATE_YEAR_MIN} to ${DATE_YEAR_MAX}, or leave it empty.`;

export const importantDateInputSchema = z
  .object({
    title: z
      .string({ error: "Give the date a name." })
      .trim()
      .min(1, "Give the date a name.")
      .max(DATE_TITLE_MAX, `Keep the name under ${DATE_TITLE_MAX} characters.`),
    kind: z.enum(["BIRTHDAY", "ANNIVERSARY", "OTHER"]),
    day: z.preprocess(
      emptyToNull,
      z.coerce
        .number({ error: "Enter the day." })
        .int("Enter the day.")
        .min(1, "Enter the day.")
        .max(31, "There's no such day."),
    ),
    month: z.coerce.number().int().min(1).max(12),
    year: z.preprocess(
      emptyToNull,
      z.coerce
        .number({ error: YEAR_MESSAGE })
        .int(YEAR_MESSAGE)
        .min(DATE_YEAR_MIN, YEAR_MESSAGE)
        .max(DATE_YEAR_MAX, YEAR_MESSAGE)
        .nullable(),
    ),
    remindDaysBefore: z.preprocess(
      emptyToNull,
      z.coerce
        .number()
        .refine((days) => REMIND_DAYS_BEFORE.some((option) => option === days))
        .nullable(),
    ),
  })
  .superRefine((input, ctx) => {
    if (isRealYearlyDate(input)) return;
    ctx.addIssue({
      code: "custom",
      path: ["day"],
      message:
        input.month === 2 && input.day === 29
          ? `There was no February 29 in ${input.year}.`
          : "There's no such day in that month.",
    });
  });

export type ImportantDateInput = z.output<typeof importantDateInputSchema>;
