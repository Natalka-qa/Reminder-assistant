import { z } from "zod";
import { calendarDate } from "@/lib/date/calendar-date";

// sprint-29-tasks.md S29-02 — cycle marks as the browser sends them.

export const CYCLE_DAYS_MIN = 20;
export const CYCLE_DAYS_MAX = 45;
export const PERIOD_DAYS_MIN = 2;
export const PERIOD_DAYS_MAX = 10;
export const CUSTOM_WORD_MAX = 40;
export const CUSTOM_WORDS_MAX = 20;
const FIRST_DAY = "2000-01-01";

export const cycleDateSchema = z
  .string({ error: "Choose a day." })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a day.")
  .refine((date) => {
    const [year, month, day] = date.split("-").map(Number);
    return date >= FIRST_DAY && calendarDate(year, month, day) === date;
  }, "Choose a day.");

export const periodInputSchema = z.object({
  startedOn: cycleDateSchema,
  endedOn: cycleDateSchema.nullable(),
});

export const cycleSettingsSchema = z.object({
  enabled: z.boolean(),
  cycleDays: z.number().int().min(CYCLE_DAYS_MIN).max(CYCLE_DAYS_MAX),
  periodDays: z.number().int().min(PERIOD_DAYS_MIN).max(PERIOD_DAYS_MAX),
  // S29-06.
  remindAhead: z.boolean(),
  // S29-04.
  activityGroups: z
    .array(z.enum(["DOCTOR", "WATER", "BODY", "EFFORT", "PLANS"]))
    .max(5)
    .transform((groups) => [...new Set(groups)]),
  customWords: z
    .array(
      z
        .string()
        .trim()
        .min(2, "Use at least two letters.")
        .max(CUSTOM_WORD_MAX, `Keep it under ${CUSTOM_WORD_MAX} characters.`),
    )
    .max(CUSTOM_WORDS_MAX, `Up to ${CUSTOM_WORDS_MAX} words of your own.`),
});

export const daySignalSchema = z.object({
  date: cycleDateSchema,
  signal: z.enum(["flow", "cramps", "headache", "mood", "energy"]),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
});

export type CycleSettingsInput = z.output<typeof cycleSettingsSchema>;
