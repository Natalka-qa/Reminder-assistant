import { describe, expect, it } from "vitest";
import {
  datesBetween,
  daysInRange,
  daysUntilLabel,
  isRealYearlyDate,
  nextDay,
  upcoming,
  yearsLabel,
} from "./important-date";

const olya = { month: 1, day: 14, year: 1992 };
const leap = { month: 2, day: 29, year: 2000 };

describe("nextDay", () => {
  it("finds it later this year", () => {
    expect(nextDay({ month: 12, day: 31, year: null }, "2026-12-24")).toEqual({
      date: "2026-12-31",
      years: null,
      daysUntil: 7,
    });
  });

  it("goes over the new year", () => {
    expect(nextDay(olya, "2026-12-24")).toEqual({
      date: "2027-01-14",
      years: 35,
      daysUntil: 21,
    });
  });

  it("counts today, and the next day moves on a year", () => {
    expect(nextDay(olya, "2027-01-14")).toMatchObject({
      years: 35,
      daysUntil: 0,
    });
    expect(nextDay(olya, "2027-01-15")).toEqual({
      date: "2028-01-14",
      years: 36,
      daysUntil: 364,
    });
  });

  it("puts February 29 on the 28th in a common year", () => {
    expect(nextDay(leap, "2027-02-01").date).toBe("2027-02-28");
    expect(nextDay(leap, "2028-02-28")).toMatchObject({
      date: "2028-02-29",
      daysUntil: 1,
    });
    expect(nextDay(leap, "2027-03-01").date).toBe("2028-02-29");
  });

  it("waits for a first year still ahead, without a count", () => {
    expect(
      nextDay({ month: 6, day: 5, year: 2028 }, "2026-12-24"),
    ).toMatchObject({ date: "2028-06-05", years: null });
  });
});

describe("daysInRange", () => {
  it("includes both ends", () => {
    expect(daysInRange(olya, "2027-01-14", "2027-01-20")).toHaveLength(1);
    expect(daysInRange(olya, "2027-01-08", "2027-01-14")).toHaveLength(1);
    expect(daysInRange(olya, "2027-01-15", "2027-01-31")).toEqual([]);
  });

  it("finds it in a week across the new year", () => {
    expect(
      daysInRange({ month: 1, day: 2, year: null }, "2026-12-28", "2027-01-03"),
    ).toEqual([{ date: "2027-01-02", years: null }]);
  });

  it("shows nothing before the first year", () => {
    expect(daysInRange(olya, "1991-01-01", "1991-12-31")).toEqual([]);
    expect(daysInRange(olya, "1992-01-01", "1992-12-31")).toEqual([
      { date: "1992-01-14", years: null },
    ]);
  });
});

it("lists what falls in a week, by day and name", () => {
  const dates = [
    {
      id: "w",
      title: "Wedding",
      kind: "ANNIVERSARY" as const,
      month: 1,
      day: 2,
      year: 2017,
    },
    {
      id: "z",
      title: "Zoe",
      kind: "BIRTHDAY" as const,
      month: 12,
      day: 31,
      year: null,
    },
    {
      id: "a",
      title: "Anna",
      kind: "BIRTHDAY" as const,
      month: 12,
      day: 31,
      year: 1992,
    },
    {
      id: "x",
      title: "Later",
      kind: "OTHER" as const,
      month: 1,
      day: 4,
      year: null,
    },
  ];
  expect(
    datesBetween(dates, "2026-12-28", "2027-01-03").map(
      ({ date, icon, title, years }) => [date, icon, title, years],
    ),
  ).toEqual([
    ["2026-12-31", "🎂", "Anna", "Turns 34"],
    ["2026-12-31", "🎂", "Zoe", null],
    ["2027-01-02", "💍", "Wedding", "10 years"],
  ]);
});

it("sorts the soonest first, then by name", () => {
  const dates = [
    { title: "Past", month: 12, day: 23, year: null },
    { title: "Zoe", month: 1, day: 14, year: null },
    { title: "Anna", month: 1, day: 14, year: null },
    { title: "Today", month: 12, day: 24, year: null },
  ];
  expect(upcoming(dates, "2026-12-24").map((date) => date.title)).toEqual([
    "Today",
    "Anna",
    "Zoe",
    "Past",
  ]);
});

it("knows a real day from one that isn't", () => {
  expect(isRealYearlyDate({ month: 2, day: 29, year: null })).toBe(true);
  expect(isRealYearlyDate({ month: 2, day: 29, year: 2000 })).toBe(true);
  expect(isRealYearlyDate({ month: 2, day: 29, year: 2023 })).toBe(false);
  expect(isRealYearlyDate({ month: 4, day: 31, year: null })).toBe(false);
  expect(isRealYearlyDate({ month: 13, day: 1, year: null })).toBe(false);
});

it("words the days left and the years", () => {
  expect([0, 1, 21].map(daysUntilLabel)).toEqual([
    "Today",
    "Tomorrow",
    "In 21 days",
  ]);
  expect(yearsLabel("BIRTHDAY", 35)).toBe("Turns 35");
  expect(yearsLabel("ANNIVERSARY", 1)).toBe("1 year");
  expect(yearsLabel("ANNIVERSARY", 10)).toBe("10 years");
  expect(yearsLabel("BIRTHDAY", null)).toBeNull();
});
