import { describe, expect, it } from "vitest";
import { shiftDate } from "@/lib/date/calendar-date";
import { cycleStatus } from "./cycle-forecast";
import { endQuestion, startQuestion, unusualRemark } from "./cycle-hints";
import type { PeriodMark } from "./cycle-marks";

const defaults = { cycleDays: 28, periodDays: 5 };

/** Periods `lengths` days apart, the last on Dec 1. */
function marked(
  lengths: number[],
  { days = 5, lastDays = days as number | null } = {},
): PeriodMark[] {
  const starts = ["2026-12-01"];
  for (const length of [...lengths].reverse()) {
    starts.unshift(shiftDate(starts[0], -length));
  }
  return starts.map((startedOn, index) => {
    const lasted = index === starts.length - 1 ? lastDays : days;
    return {
      id: startedOn,
      startedOn,
      endedOn: lasted === null ? null : shiftDate(startedOn, lasted - 1),
    };
  });
}

describe("startQuestion", () => {
  const steady = marked([28, 28, 28]); // next on Dec 29
  const ask = (today: string) => startQuestion(steady, defaults, today);

  it("waits for the expected day", () => {
    expect(ask("2026-12-28")).toBeNull();
    expect(ask("2026-12-29")).toMatchObject({
      hint: { title: "Did your period start?", detail: null },
      key: "start:2026-12-01",
      until: "2026-12-31",
    });
  });

  it("says how late it is", () => {
    expect(ask("2026-12-30")?.hint).toMatchObject({
      detail: "It's 1 day later than expected.",
    });
    expect(ask("2027-01-03")?.hint).toMatchObject({
      detail: "It's 5 days later than expected.",
    });
  });

  it("stops after a whole cycle, and has nothing to ask without marks", () => {
    expect(ask("2027-03-01")).toBeNull();
    expect(startQuestion([], defaults, "2026-12-29")).toBeNull();
  });
});

describe("endQuestion", () => {
  const open = marked([28, 28, 28], { lastDays: null }); // usually to Dec 5
  const ask = (today: string) => endQuestion(open, defaults, today);

  it("asks once it's past the usual length", () => {
    expect(ask("2026-12-05")).toBeNull();
    expect(ask("2026-12-06")).toMatchObject({
      hint: {
        periodId: "2026-12-01",
        days: [
          { label: "Yesterday", date: "2026-12-05" },
          { label: "Today", date: "2026-12-06" },
        ],
      },
      until: "2026-12-07",
    });
    expect(ask("2026-12-08")?.hint).toMatchObject({
      days: [
        { label: "On Dec 5", date: "2026-12-05" },
        { label: "Yesterday" },
        { label: "Today" },
      ],
    });
  });

  it("stops after two weeks, and once it's marked", () => {
    expect(ask("2026-12-15")).toBeNull();
    expect(
      endQuestion(marked([28, 28, 28]), defaults, "2026-12-08"),
    ).toBeNull();
  });
});

describe("unusualRemark", () => {
  const remark = (periods: PeriodMark[]) =>
    unusualRemark(periods, "2026-12-20")?.hint;

  it("is quiet about an ordinary cycle", () => {
    expect(remark(marked([28, 27, 29, 33]))).toBeUndefined();
    expect(remark([])).toBeUndefined();
  });

  it("needs three cycles to compare with", () => {
    expect(remark(marked([28, 28, 40]))).toBeUndefined();
  });

  it("names one unusual cycle", () => {
    expect(remark(marked([28, 28, 28, 38]))).toMatchObject({
      title: "Your last cycle was 38 days, usually about 28",
      detail: expect.stringContaining("Travel, stress"),
    });
    expect(remark(marked([28, 28, 28, 19]))).toBeDefined();
  });

  it("suggests a doctor when it repeats", () => {
    expect(remark(marked([28, 28, 28, 38, 28, 40]))).toMatchObject({
      detail: expect.stringContaining("not the first time"),
    });
  });

  it("takes a doubled cycle for a missed mark", () => {
    expect(remark(marked([28, 28, 28, 56]))).toBeUndefined();
  });

  it("notices a long period", () => {
    expect(remark(marked([28, 28, 28], { lastDays: 10 }))).toMatchObject({
      title: "This period lasted 10 days",
      detail: expect.stringContaining("Travel, stress"),
    });
    expect(remark(marked([28, 28, 28], { days: 10 }))).toMatchObject({
      detail: expect.stringContaining("not the first time"),
    });
  });
});

describe("Still going", () => {
  it("counts as the period until the day it was said", () => {
    const [open] = marked([], { lastDays: null });
    const going = [{ ...open, goingOn: "2026-12-07" }];
    expect(endQuestion(going, defaults, "2026-12-07")).toBeNull();
    expect(cycleStatus(going, defaults, "2026-12-07")).toEqual({
      kind: "period",
      day: 7,
    });
  });
});
