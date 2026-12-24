import { describe, expect, it } from "vitest";
import {
  NO_SIGNALS,
  dayMarks,
  periodProblem,
  signalsSummary,
  startToMove,
} from "./cycle-marks";

const today = "2026-12-24";
const november = {
  id: "nov",
  startedOn: "2026-11-20",
  endedOn: "2026-11-24",
};
const december = { id: "dec", startedOn: "2026-12-18", endedOn: null };
const periods = [december, november];
const on = (date: string, marks = periods) => dayMarks(marks, date, today, 5);

describe("dayMarks", () => {
  it("offers a start with nothing marked", () => {
    expect(on("2026-12-24", [])).toEqual({
      period: null,
      day: null,
      canStart: true,
      canEnd: null,
    });
  });

  it("counts the days and offers the end", () => {
    expect(on("2026-12-20")).toEqual({
      period: december,
      day: 3,
      canStart: false,
      canEnd: december,
    });
    // Past the usual length with no end marked: it can still be ended here.
    expect(on("2026-12-24")).toMatchObject({ day: null, canEnd: december });
  });

  it("doesn't offer the end where it's marked, but can move it", () => {
    expect(on("2026-11-24")).toMatchObject({ day: 5, canEnd: null });
    expect(on("2026-11-23")).toMatchObject({ day: 4, canEnd: november });
    expect(on("2026-11-26")).toMatchObject({ day: null, canEnd: november });
  });

  it("offers the next start from two weeks after the last", () => {
    expect(on("2026-12-03")).toMatchObject({ canStart: false });
    expect(on("2026-12-04")).toMatchObject({ canStart: true, canEnd: null });
  });

  it("offers nothing ahead of today", () => {
    expect(on("2026-12-25")).toMatchObject({ canStart: false, canEnd: null });
    expect(on("2027-01-20")).toMatchObject({ canStart: false, canEnd: null });
  });
});

describe("startToMove", () => {
  it("is the one begun within two weeks after", () => {
    expect(startToMove(periods, "2026-12-16")).toBe(december);
    expect(startToMove(periods, "2026-12-04")).toBeNull();
    expect(startToMove(periods, "2026-12-18")).toBeNull();
  });
});

describe("periodProblem", () => {
  const problem = (startedOn: string, endedOn: string | null) =>
    periodProblem({ startedOn, endedOn }, [november], today);

  it.each([
    ["2026-12-20", null],
    ["2026-12-24", "2026-12-24"],
    ["2026-12-01", "2026-12-14"],
    ["2026-11-25", "2026-11-26"],
  ])("accepts %s – %s", (startedOn, endedOn) => {
    expect(problem(startedOn, endedOn)).toBeNull();
  });

  it.each([
    ["2026-12-25", null, "up to today"],
    ["2026-12-20", "2026-12-25", "up to today"],
    ["2026-12-20", "2026-12-19", "before the first"],
    ["2026-12-01", "2026-12-15", "up to 14 days"],
    ["2026-11-22", null, "already marked"],
    ["2026-11-18", "2026-11-20", "already marked"],
  ])("refuses %s – %s", (startedOn, endedOn, message) => {
    expect(problem(startedOn, endedOn)).toContain(message);
  });
});

describe("signalsSummary", () => {
  it("names what's marked", () => {
    expect(signalsSummary({ ...NO_SIGNALS, cramps: 3, mood: 1 })).toBe(
      "Cramps: strong · Mood: low",
    );
    expect(signalsSummary(NO_SIGNALS)).toBe("");
  });
});
