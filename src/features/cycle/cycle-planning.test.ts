import { describe, expect, it } from "vitest";
import type { CycleDayKind } from "./cycle-view";
import {
  clearDaysAfter,
  cycleChoiceOf,
  dayList,
  expectedOn,
  mergeWarnings,
  riskyDates,
  warningText,
  type CycleWarning,
} from "./cycle-planning";

// Tuesday Jan 12 to Saturday Jan 16, 2027.
const kinds = new Map<string, CycleDayKind>([
  ["2027-01-12", "possible"],
  ["2027-01-13", "expected"],
  ["2027-01-14", "expected"],
  ["2027-01-15", "expected"],
  ["2027-01-16", "possible"],
]);

const warning: CycleWarning = {
  activity: "BODY",
  dates: ["2027-01-14"],
  expected: "Jan 12–13",
  series: false,
  move: { date: "2027-01-18", time: "18:00" },
  movableDays: 0,
};

describe("riskyDates", () => {
  it("keeps the likely days from today on", () => {
    expect(
      riskyDates(
        ["2027-01-20", "2027-01-15", "2027-01-12"],
        kinds,
        "2027-01-13",
      ),
    ).toEqual(["2027-01-15"]);
  });
});

describe("clearDaysAfter", () => {
  it("leaves a day to spare after the period", () => {
    expect(clearDaysAfter("2027-01-13", kinds)).toEqual([
      "2027-01-18",
      "2027-01-19",
      "2027-01-20",
      "2027-01-21",
      "2027-01-22",
      "2027-01-23",
      "2027-01-24",
    ]);
  });

  it("skips weekends and the series' own days", () => {
    expect(
      clearDaysAfter("2027-01-13", kinds, {
        weekdaysOnly: true,
        taken: ["2027-01-19"],
      }),
    ).toEqual(["2027-01-18", "2027-01-20", "2027-01-21", "2027-01-22"]);
  });

  it("stays within the days a series has so far", () => {
    expect(
      clearDaysAfter("2027-01-13", kinds, { until: "2027-01-19" }),
    ).toEqual(["2027-01-18", "2027-01-19"]);
  });

  it("doesn't run into the next period", () => {
    const next = new Map(kinds).set("2027-01-19", "possible");
    expect(clearDaysAfter("2027-01-13", next)).not.toContain("2027-01-19");
  });
});

describe("expectedOn", () => {
  const windows = [
    {
      expected: "2027-01-13",
      earliest: "2027-01-12",
      latest: "2027-01-14",
      end: "2027-01-18",
    },
  ];

  it("names when it may start, or that it has", () => {
    expect(expectedOn("2027-01-16", windows)).toBe("Jan 12–14");
    expect(expectedOn("2026-12-25", windows)).toBeNull();
  });
});

describe("warningText", () => {
  it("is about one day, or some of a series", () => {
    expect(warningText(warning)).toEqual({
      title: "Your period may be around this day",
      lines: ["It may start Jan 12–13."],
    });
    const series = warningText({
      ...warning,
      series: true,
      expected: null,
      dates: ["2027-01-12", "2027-01-14"],
    });
    expect(series.title).toContain("some of these days");
    expect(series.lines).toEqual([
      "It may still be going on then.",
      "Days affected: Jan 12 and Jan 14.",
    ]);
  });

  it("sends a doctor's visit to the clinic, and never delays urgent ones", () => {
    const { lines } = warningText({ ...warning, activity: "DOCTOR" });
    expect(lines.at(-1)).toContain("check with the clinic");
    expect(lines.at(-1)).toContain("urgent");
  });
});

describe("dayList", () => {
  it("cuts a long list", () => {
    const days = [1, 2, 3, 4, 5].map((day) => `2027-01-0${day}`);
    expect(dayList(days)).toBe("Jan 1, Jan 2, Jan 3 and 2 more");
  });
});

describe("mergeWarnings", () => {
  it("asks once about several tasks", () => {
    expect(mergeWarnings([])).toBeNull();
    expect(
      mergeWarnings([
        { ...warning, movableDays: 1 },
        { ...warning, dates: ["2027-01-12"], movableDays: 1 },
      ]),
    ).toMatchObject({
      dates: ["2027-01-12", "2027-01-14"],
      series: true,
      move: null,
      movableDays: 2,
    });
  });
});

describe("cycleChoiceOf", () => {
  it("takes only the known answers", () => {
    expect(cycleChoiceOf("keep")).toBe("keep");
    expect(cycleChoiceOf("yes")).toBeNull();
    expect(cycleChoiceOf(null)).toBeNull();
  });
});
