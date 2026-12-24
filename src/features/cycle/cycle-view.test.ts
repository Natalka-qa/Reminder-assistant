import { describe, expect, it } from "vitest";
import { shiftDate } from "@/lib/date/calendar-date";
import type { CalendarCycle } from "./cycle-marks";
import { cycleKinds, cycleLabel, patternsOn, startRange } from "./cycle-view";

/** Five-day periods `lengths` days apart, the last on `lastStart`. */
function cycleOf(lastStart: string, lengths: number[]): CalendarCycle {
  const starts = [lastStart];
  for (const days of [...lengths].reverse()) {
    starts.unshift(shiftDate(starts[0], -days));
  }
  return {
    periods: starts.map((startedOn) => ({
      id: startedOn,
      startedOn,
      endedOn: shiftDate(startedOn, 4),
    })),
    defaults: { cycleDays: 28, periodDays: 5 },
    periodDays: 5,
    logs: {},
    patterns: [],
  };
}

const steady = cycleOf("2026-12-01", [28, 28, 28]);
const learning = cycleOf("2026-12-01", []);

describe("startRange", () => {
  it.each([
    ["2027-01-14", "2027-01-14", "Jan 14"],
    ["2027-01-12", "2027-01-16", "Jan 12–16"],
    ["2027-01-30", "2027-02-03", "Jan 30 – Feb 3"],
  ])("%s to %s", (earliest, latest, text) => {
    expect(startRange({ earliest, latest })).toBe(text);
  });
});

describe("cycleLabel", () => {
  it.each([
    ["2026-12-03", "Period · day 3", null],
    ["2026-12-24", "Period expected in 5 days", "Start: Dec 29"],
    ["2026-12-28", "Period expected tomorrow", "Start: Dec 29"],
    ["2026-12-29", "Period expected today", "Start: Dec 29"],
    ["2026-12-30", "1 day later than expected", null],
    ["2027-01-01", "3 days later than expected", null],
  ])("today, %s", (today, title, detail) => {
    expect(cycleLabel(steady, today, today)).toEqual({ title, detail });
  });

  it("says when it's still learning", () => {
    expect(cycleLabel(learning, "2026-12-24", "2026-12-24")).toEqual({
      title: "Period expected in 5 days",
      detail: "Start: Dec 26 – Jan 1 · still learning",
    });
    expect(cycleLabel(learning, "2026-12-27", "2026-12-27")?.title).toBe(
      "Period may start any day",
    );
  });

  it("tells expected days ahead from possible ones", () => {
    const on = (date: string) => cycleLabel(learning, date, "2026-12-24");
    expect(on("2026-12-26")?.title).toBe("Period possible");
    expect(on("2026-12-30")?.title).toBe("Period expected");
    expect(on("2027-01-10")).toBeNull();
  });

  it("only expects the days ahead of one still going", () => {
    const open: CalendarCycle = {
      ...learning,
      periods: [{ id: "a", startedOn: "2026-12-23", endedOn: null }],
    };
    expect(cycleLabel(open, "2026-12-25", "2026-12-24")).toEqual({
      title: "Period expected",
      detail: "Day 3",
    });
  });

  it("has nothing to say about other days, or long after the last mark", () => {
    expect(cycleLabel(steady, "2026-12-10", "2026-12-24")).toBeNull();
    expect(cycleLabel(steady, "2027-03-01", "2027-03-01")).toBeNull();
  });
});

describe("cycleKinds", () => {
  it("is empty while it's off", () => {
    expect(
      cycleKinds(null, "2026-12-24", "2026-12-01", "2026-12-31").size,
    ).toBe(0);
  });
});

describe("patternsOn", () => {
  const cycle: CalendarCycle = {
    ...steady, // the next one on Dec 29
    patterns: [
      { key: "headache", from: -2, to: -1, hits: 3, cycles: 4 },
      { key: "energy", from: 0, to: 0, hits: 3, cycles: 4 },
    ],
  };
  const on = (date: string) => patternsOn(cycle, date, "2026-12-20");

  it("counts from the next period expected", () => {
    expect(on("2026-12-26")).toEqual([]);
    expect(on("2026-12-27")).toEqual(["Headaches often come around this time"]);
    expect(on("2026-12-29")).toEqual([
      "Low energy often comes around this time",
    ]);
  });

  it("says nothing about past days", () => {
    expect(on("2026-12-01")).toEqual([]);
  });
});
