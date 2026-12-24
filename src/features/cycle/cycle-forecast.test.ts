import { describe, expect, it } from "vitest";
import { shiftDate } from "@/lib/date/calendar-date";
import {
  cycleDaysBetween,
  cycleStatus,
  forecastCycle,
  type MarkedPeriod,
} from "./cycle-forecast";

const defaults = { cycleDays: 28, periodDays: 5 };

/** Periods `lengths` days apart (oldest first), the last on `lastStart`. */
function history(
  lastStart: string,
  lengths: number[],
  periodDays: number | null = 5,
): MarkedPeriod[] {
  const starts = [lastStart];
  for (const days of [...lengths].reverse()) {
    starts.unshift(shiftDate(starts[0], -days));
  }
  return starts.map((startedOn) => ({
    startedOn,
    endedOn: periodDays === null ? null : shiftDate(startedOn, periodDays - 1),
  }));
}

describe("forecastCycle", () => {
  it("has nothing to say without marks", () => {
    expect(forecastCycle([], defaults, "2026-12-24")).toEqual({
      learning: true,
      cycleDays: 28,
      periodDays: 5,
      windows: [],
    });
  });

  it("starts from the settings, with a wide window", () => {
    const { learning, windows } = forecastCycle(
      history("2026-12-20", []),
      { cycleDays: 30, periodDays: 4 },
      "2026-12-24",
    );
    expect(learning).toBe(true);
    expect(windows).toHaveLength(3);
    expect(windows[0]).toEqual({
      expected: "2027-01-19",
      earliest: "2027-01-16",
      latest: "2027-01-22",
      // Four days set, five marked: between them, rounded up.
      end: "2027-01-26",
    });
  });

  it("names one day for a steady cycle", () => {
    const { learning, windows } = forecastCycle(
      history("2026-12-20", [30, 30, 30]),
      defaults,
      "2026-12-24",
    );
    expect(learning).toBe(false);
    expect(windows[0]).toEqual({
      expected: "2027-01-19",
      earliest: "2027-01-19",
      latest: "2027-01-19",
      end: "2027-01-23",
    });
  });

  it("gives a range for an uneven one, wider further ahead", () => {
    const { windows } = forecastCycle(
      history("2026-12-20", [26, 31, 28, 30, 27, 29]),
      defaults,
      "2026-12-24",
    );
    const width = ({ expected, latest }: (typeof windows)[number]) =>
      Number(new Date(latest)) - Number(new Date(expected));
    expect(width(windows[0])).toBeGreaterThan(0);
    expect(width(windows[2])).toBeGreaterThan(width(windows[0]));
  });

  it.each([
    ["the latest", [28, 28, 28, 28, 41]],
    ["an older one", [28, 41, 28, 28, 28]],
    ["a missed mark", [28, 28, 56, 28, 28]],
  ])("isn't moved by one unusual cycle: %s", (_, lengths) => {
    const { cycleDays, windows } = forecastCycle(
      history("2026-12-20", lengths),
      defaults,
      "2026-12-24",
    );
    expect(cycleDays).toBe(28);
    expect(windows[0].latest).toBe(windows[0].expected);
  });

  it("follows a lasting change, and only the last six cycles", () => {
    const { cycleDays } = forecastCycle(
      history("2026-12-20", [35, 35, 35, 28, 28, 28]),
      defaults,
      "2026-12-24",
    );
    expect(cycleDays).toBe(28);
    expect(
      forecastCycle(
        history("2026-12-20", [40, 40, 40, 40, 25, 25, 25, 25, 25, 25]),
        defaults,
        "2026-12-24",
      ).windows[0],
    ).toMatchObject({ expected: "2027-01-14", latest: "2027-01-14" });
  });

  it("doesn't take a missed mark for a long cycle while learning", () => {
    expect(
      forecastCycle(history("2026-12-20", [56]), defaults, "2026-12-24")
        .cycleDays,
    ).toBe(28);
  });

  it("moves a late one to today, and the next ones with it", () => {
    const { windows } = forecastCycle(
      history("2026-11-22", [28, 28, 28]),
      defaults,
      "2026-12-24",
    );
    expect(windows.map(({ expected }) => expected)).toEqual([
      "2026-12-24",
      "2027-01-21",
      "2027-02-18",
    ]);
    expect(windows[0].earliest).toBe("2026-12-24");
    expect(windows[0].latest).toBe("2026-12-27");
  });

  it("stops guessing a whole cycle after it was due", () => {
    const periods = history("2026-10-01", [28, 28, 28]);
    expect(forecastCycle(periods, defaults, "2026-11-26").windows).toHaveLength(
      3,
    );
    expect(forecastCycle(periods, defaults, "2026-11-27").windows).toEqual([]);
  });

  it("ignores the order of marks and any in the future", () => {
    const periods = history("2026-12-20", [30, 30, 30]);
    expect(
      forecastCycle(
        [{ startedOn: "2027-01-02", endedOn: null }, ...periods].reverse(),
        defaults,
        "2026-12-24",
      ),
    ).toEqual(forecastCycle(periods, defaults, "2026-12-24"));
  });
});

describe("cycleStatus", () => {
  const steady = history("2026-12-01", [28, 28, 28]);

  it.each([
    ["2026-12-01", { kind: "period", day: 1 }],
    ["2026-12-05", { kind: "period", day: 5 }],
    ["2026-12-06", { kind: "upcoming", daysUntil: 23 }],
    ["2026-12-28", { kind: "upcoming", daysUntil: 1 }],
    ["2026-12-29", { kind: "due" }],
    ["2027-01-01", { kind: "late", daysLate: 3 }],
    ["2027-01-26", { kind: "late", daysLate: 28 }],
    ["2027-01-27", { kind: "lapsed" }],
  ])("on %s", (today, status) => {
    expect(cycleStatus(steady, defaults, today)).toEqual(status);
  });

  it("isn't late inside the window", () => {
    const one = history("2026-12-01", []);
    expect(cycleStatus(one, defaults, "2026-12-26")).toEqual({ kind: "due" });
    expect(cycleStatus(one, defaults, "2027-01-01")).toEqual({ kind: "due" });
    expect(cycleStatus(one, defaults, "2027-01-02")).toEqual({
      kind: "late",
      daysLate: 4,
    });
  });

  it("ends an unmarked period after its usual length", () => {
    const open = history("2026-12-01", [], null);
    expect(cycleStatus(open, defaults, "2026-12-05")).toEqual({
      kind: "period",
      day: 5,
    });
    expect(cycleStatus(open, defaults, "2026-12-06").kind).toBe("upcoming");
  });

  it("says nothing without marks", () => {
    expect(cycleStatus([], defaults, "2026-12-24")).toEqual({ kind: "none" });
  });
});

describe("cycleDaysBetween", () => {
  it("tells marked, expected and possible days apart", () => {
    const days = cycleDaysBetween(
      history("2026-12-20", [], 5),
      defaults,
      "2026-12-24",
      "2026-12-23",
      "2027-01-24",
    );
    const of = (kind: string) =>
      days.filter((day) => day.kind === kind).map(({ date }) => date);
    expect(of("period")).toEqual(["2026-12-23", "2026-12-24"]);
    expect(of("expected")).toEqual([
      "2027-01-17",
      "2027-01-18",
      "2027-01-19",
      "2027-01-20",
      "2027-01-21",
    ]);
    expect(of("possible")).toEqual([
      "2027-01-14",
      "2027-01-15",
      "2027-01-16",
      "2027-01-22",
      "2027-01-23",
      "2027-01-24",
    ]);
  });

  it("only expects the rest of one still going", () => {
    expect(
      cycleDaysBetween(
        [{ startedOn: "2026-12-23", endedOn: null }],
        defaults,
        "2026-12-24",
        "2026-12-20",
        "2026-12-31",
      ),
    ).toEqual([
      { date: "2026-12-23", kind: "period" },
      { date: "2026-12-24", kind: "period" },
      { date: "2026-12-25", kind: "expected" },
      { date: "2026-12-26", kind: "expected" },
      { date: "2026-12-27", kind: "expected" },
    ]);
  });

  it("cuts an unmarked end short at the next start", () => {
    expect(
      cycleDaysBetween(
        [
          { startedOn: "2026-12-01", endedOn: null },
          { startedOn: "2026-12-04", endedOn: "2026-12-05" },
        ],
        defaults,
        "2026-12-24",
        "2026-12-01",
        "2026-12-10",
      ).map(({ date }) => date),
    ).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
  });
});
