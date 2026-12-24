import { describe, expect, it } from "vitest";
import { shiftDate } from "@/lib/date/calendar-date";
import { NO_SIGNALS, type DaySignals } from "./cycle-marks";
import { findPatterns, patternText, type DayLog } from "./cycle-patterns";

const TODAY = "2026-12-24";
const STARTS = ["2026-09-01", "2026-09-29", "2026-10-27", "2026-11-24"];
const periods = STARTS.map((startedOn) => ({
  startedOn,
  endedOn: shiftDate(startedOn, 4),
}));

const log = (date: string, signals: Partial<DaySignals>): DayLog => ({
  ...NO_SIGNALS,
  ...signals,
  date,
});
const around = (offsets: number[], signals: Partial<DaySignals>) =>
  STARTS.slice(0, offsets.length).map((start, index) =>
    log(shiftDate(start, offsets[index]), signals),
  );

describe("findPatterns", () => {
  it("finds what comes back before a period", () => {
    const [found, ...rest] = findPatterns(
      periods,
      around([-1, -2, -1, -2], { headache: 2 }),
      TODAY,
    );
    expect(rest).toEqual([]);
    expect(found).toEqual({
      key: "headache",
      from: -2,
      to: -1,
      hits: 4,
      cycles: 4,
    });
  });

  it("names one day when it's always the same", () => {
    expect(
      findPatterns(periods, around([0, 0, 0, 0], { cramps: 3 }), TODAY),
    ).toMatchObject([{ key: "cramps", from: 0, to: 0 }]);
  });

  it("needs three cycles", () => {
    expect(
      findPatterns(periods, around([-1, -1], { headache: 1 }), TODAY),
    ).toEqual([]);
    expect(
      findPatterns(
        periods.slice(0, 2),
        around([-1, -1, -1, -1], { headache: 1 }),
        TODAY,
      ),
    ).toEqual([]);
  });

  it("needs most of the cycles with marks", () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      shiftDate("2026-06-09", index * 28),
    );
    const logs = many.map((start, index) =>
      log(start, index < 3 ? { cramps: 2, mood: 3 } : { mood: 3 }),
    );
    expect(
      findPatterns(
        many.map((startedOn) => ({ startedOn, endedOn: null })),
        logs,
        TODAY,
      ),
    ).toEqual([]);
  });

  it("isn't fooled by what is there every day", () => {
    const logs = Array.from({ length: 110 }, (_, index) =>
      log(shiftDate("2026-09-01", index), { headache: 1 }),
    );
    expect(findPatterns(periods, logs, TODAY)).toEqual([]);
  });

  it("counts only low mood and heavy flow", () => {
    expect(
      findPatterns(periods, around([-1, -1, -1, -1], { mood: 3 }), TODAY),
    ).toEqual([]);
    expect(
      findPatterns(periods, around([1, 1, 1, 1], { flow: 3 }), TODAY),
    ).toMatchObject([{ key: "flow", from: 1, to: 1 }]);
  });
});

describe("patternText", () => {
  const of = (from: number, to: number) =>
    patternText({ key: "headache", from, to, hits: 3, cycles: 3 });

  it("says when", () => {
    expect(of(-2, -1)).toBe("Headaches often come 1–2 days before your period");
    expect(of(-1, -1)).toBe("Headaches often come the day before your period");
    expect(of(-3, -3)).toBe("Headaches often come 3 days before your period");
    expect(of(0, 1)).toBe("Headaches often come on days 1–2 of your period");
    expect(
      patternText({ key: "mood", from: 0, to: 0, hits: 3, cycles: 3 }),
    ).toBe("Low mood often comes on day 1 of your period");
  });
});
