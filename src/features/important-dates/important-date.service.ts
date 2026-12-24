import "server-only";
import { importantDateInputSchema } from "@/lib/validation/important-date";
import { zonedNow } from "@/lib/date";
import { remindedOnSave } from "./date-reminder";
import { datesBetween, upcoming } from "./important-date";
import { importantDateRepository } from "./important-date.repository";
import {
  ImportantDateNotFoundError,
  InvalidImportantDateError,
} from "./important-date.errors";

/** Dates one user may keep. */
export const IMPORTANT_DATES_MAX = 300;

function parseInput(raw: unknown) {
  const parsed = importantDateInputSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new InvalidImportantDateError(
      issue.message,
      String(issue.path[0] ?? ""),
    );
  }
  return parsed.data;
}

function withReminded(input: ReturnType<typeof parseInput>, timezone: string) {
  const now = zonedNow(timezone);
  return {
    ...input,
    ...remindedOnSave(input, now.toISODate()!, now.hour * 60 + now.minute),
  };
}

// sprint-28-tasks.md — one user's yearly dates. `today` is their local day.
export const importantDateService = {
  /** The soonest first. */
  async getUpcoming(userId: string, today: string) {
    return upcoming(await importantDateRepository.findAll(userId), today);
  },

  /** S28-03 — what falls on the local days `from`…`to`, both included. */
  async getBetween(userId: string, from: string, to: string) {
    return datesBetween(
      await importantDateRepository.findAll(userId),
      from,
      to,
    );
  },

  getOne(userId: string, id: string) {
    return importantDateRepository.findOwned(userId, id);
  },

  async create(userId: string, timezone: string, raw: unknown) {
    const input = parseInput(raw);
    if ((await importantDateRepository.count(userId)) >= IMPORTANT_DATES_MAX) {
      throw new InvalidImportantDateError(
        `Up to ${IMPORTANT_DATES_MAX} dates. Delete one to add another.`,
        "",
      );
    }
    await importantDateRepository.create(userId, withReminded(input, timezone));
  },

  async update(userId: string, timezone: string, id: string, raw: unknown) {
    const input = withReminded(parseInput(raw), timezone);
    if (!(await importantDateRepository.update(userId, id, input))) {
      throw new ImportantDateNotFoundError();
    }
  },

  async delete(userId: string, id: string) {
    if (!(await importantDateRepository.delete(userId, id))) {
      throw new ImportantDateNotFoundError();
    }
  },
};
