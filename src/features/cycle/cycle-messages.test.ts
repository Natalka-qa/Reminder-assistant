import { describe, expect, it } from "vitest";
import { neutralMoveLabel, neutralNotice } from "./cycle-messages";
import type { CycleWarning } from "./cycle-planning";

const warning: CycleWarning = {
  activity: "BODY",
  dates: ["2027-01-06"],
  expected: "Jan 5",
  series: false,
  move: { date: "2027-01-11", time: "18:00" },
  movableDays: 0,
};
const series = { ...warning, series: true, move: null };

describe("what the bot says", () => {
  it("never names the reason", () => {
    for (const one of [
      warning,
      series,
      { ...warning, activity: "DOCTOR" as const },
    ]) {
      expect(neutralNotice(one)).not.toMatch(/period|cycle/i);
    }
    expect(neutralNotice({ ...warning, activity: "DOCTOR" })).toContain(
      "urgent",
    );
  });

  it("offers a move when there is one", () => {
    expect(neutralMoveLabel(warning)).toBe("Move to Jan 11");
    expect(neutralMoveLabel({ ...series, movableDays: 1 })).toBe(
      "Move that day",
    );
    expect(neutralMoveLabel(series)).toBeNull();
  });
});
