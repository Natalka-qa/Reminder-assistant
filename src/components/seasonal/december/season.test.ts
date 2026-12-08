import { describe, expect, it } from "vitest";
import { adventLine, inDecemberRange, seasonFor } from "./season";

describe("inDecemberRange", () => {
  it("is on from 1 December to 6 January, inclusive", () => {
    expect(inDecemberRange(new Date("2026-11-30T12:00:00Z"), "UTC")).toBe(
      false,
    );
    expect(inDecemberRange(new Date("2026-12-01T00:00:00Z"), "UTC")).toBe(true);
    expect(inDecemberRange(new Date("2026-12-31T23:59:00Z"), "UTC")).toBe(true);
    expect(inDecemberRange(new Date("2027-01-01T00:00:00Z"), "UTC")).toBe(true);
    expect(inDecemberRange(new Date("2027-01-06T23:59:00Z"), "UTC")).toBe(true);
    expect(inDecemberRange(new Date("2027-01-07T00:00:00Z"), "UTC")).toBe(
      false,
    );
  });

  it("follows the user's calendar, not the server's", () => {
    // 30 Nov 23:30 UTC is already 1 December in Madrid.
    const lateNovember = new Date("2026-11-30T23:30:00Z");
    expect(inDecemberRange(lateNovember, "UTC")).toBe(false);
    expect(inDecemberRange(lateNovember, "Europe/Madrid")).toBe(true);
    // 6 Jan 23:30 UTC is already 7 January in Madrid.
    const lateTwelfthNight = new Date("2027-01-06T23:30:00Z");
    expect(inDecemberRange(lateTwelfthNight, "UTC")).toBe(true);
    expect(inDecemberRange(lateTwelfthNight, "Europe/Madrid")).toBe(false);
  });

  it("falls back to UTC for a timezone it can't read", () => {
    expect(
      inDecemberRange(new Date("2026-12-08T12:00:00Z"), "Nowhere/Else"),
    ).toBe(true);
  });
});

describe("seasonFor", () => {
  const december = new Date("2026-12-08T12:00:00Z");

  it("is december in range with the edition on", () => {
    expect(
      seasonFor({ timezone: "Europe/Madrid", decemberEdition: true }, december),
    ).toBe("december");
  });

  it("is null when switched off, out of range or signed out", () => {
    expect(
      seasonFor(
        { timezone: "Europe/Madrid", decemberEdition: false },
        december,
      ),
    ).toBeNull();
    expect(
      seasonFor(
        { timezone: "Europe/Madrid", decemberEdition: true },
        new Date("2027-02-01T12:00:00Z"),
      ),
    ).toBeNull();
    expect(seasonFor(null, december)).toBeNull();
  });
});

describe("adventLine", () => {
  it("counts the days of Advent up to Christmas Day", () => {
    expect(adventLine(new Date("2026-12-01T09:00:00Z"), "UTC")).toBe(
      "Day 1 of Advent",
    );
    expect(adventLine(new Date("2026-12-08T09:00:00Z"), "UTC")).toBe(
      "Day 8 of Advent",
    );
    expect(adventLine(new Date("2026-12-24T09:00:00Z"), "UTC")).toBe(
      "Day 24 of Advent",
    );
    expect(adventLine(new Date("2026-12-25T09:00:00Z"), "UTC")).toBe(
      "Christmas Day",
    );
  });

  it("is hidden after Christmas and outside December", () => {
    expect(adventLine(new Date("2026-12-26T09:00:00Z"), "UTC")).toBeNull();
    expect(adventLine(new Date("2027-01-03T09:00:00Z"), "UTC")).toBeNull();
    expect(adventLine(new Date("2026-11-30T09:00:00Z"), "UTC")).toBeNull();
  });

  it("uses the user's day", () => {
    // 24 Dec 23:30 UTC is already Christmas Day in Madrid.
    expect(adventLine(new Date("2026-12-24T23:30:00Z"), "Europe/Madrid")).toBe(
      "Christmas Day",
    );
  });
});
