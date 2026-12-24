import { describe, expect, it } from "vitest";
import { cycleDateSchema, cycleSettingsSchema, daySignalSchema } from "./cycle";

describe("cycle input", () => {
  it.each(["2026-02-30", "2026-2-3", "1999-12-31", "", null, "2026-12-24T00"])(
    "refuses %s as a day",
    (date) => {
      expect(cycleDateSchema.safeParse(date).success).toBe(false);
    },
  );

  it("takes a real day", () => {
    expect(cycleDateSchema.parse("2028-02-29")).toBe("2028-02-29");
  });

  it("keeps the usual lengths in range", () => {
    const parse = (cycleDays: number, periodDays: number) =>
      cycleSettingsSchema.safeParse({
        enabled: true,
        cycleDays,
        periodDays,
        remindAhead: false,
        activityGroups: [],
        customWords: [],
      }).success;
    expect(parse(28, 5)).toBe(true);
    expect(parse(19, 5)).toBe(false);
    expect(parse(28, 11)).toBe(false);
  });

  it("takes only known signals, 1 to 3 or none", () => {
    const parse = (signal: string, level: unknown) =>
      daySignalSchema.safeParse({ date: "2026-12-24", signal, level }).success;
    expect(parse("mood", 3)).toBe(true);
    expect(parse("mood", null)).toBe(true);
    expect(parse("mood", 4)).toBe(false);
    expect(parse("userId", 1)).toBe(false);
  });
});
