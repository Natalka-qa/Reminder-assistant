import { DateTime } from "luxon";

// DECEMBER_EDITION_SPEC.md §2 — the December edition: a seasonal layer on
// top of Light / Dark, from 1 December to 6 January in the user's timezone,
// on unless they switched it off (User.decemberEdition). Everything
// seasonal lives in this folder, one CSS block in globals.css and
// public/seasonal/december/, so the edition can be removed in one go.

export type Season = "december";

/** 1 December – 6 January (inclusive), on the user's own calendar. */
export function inDecemberRange(now: Date, timeZone: string): boolean {
  const local = DateTime.fromJSDate(now, { zone: timeZone });
  const day = local.isValid ? local : DateTime.fromJSDate(now, { zone: "UTC" });
  return day.month === 12 || (day.month === 1 && day.day <= 6);
}

/** The value for <html data-season>, or null for the usual UI. */
export function seasonFor(
  user: { timezone: string; decemberEdition: boolean } | null,
  now: Date = new Date(),
): Season | null {
  if (!user || !user.decemberEdition) return null;
  return inDecemberRange(now, user.timezone) ? "december" : null;
}

/**
 * The line under Home's date (spec §5.1): "Day N of Advent" from 1 to 24
 * December, "Christmas Day" on the 25th, nothing after.
 */
export function adventLine(now: Date, timeZone: string): string | null {
  const local = DateTime.fromJSDate(now, { zone: timeZone });
  const day = local.isValid ? local : DateTime.fromJSDate(now, { zone: "UTC" });
  if (day.month !== 12 || day.day > 25) return null;
  return day.day === 25 ? "Christmas Day" : `Day ${day.day} of Advent`;
}
