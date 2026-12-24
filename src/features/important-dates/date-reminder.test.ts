import { describe, expect, it } from "vitest";
import {
  candidateDays,
  dateReminderMessage,
  dueOn,
  remindedOnSave,
  reminderAttempt,
} from "./date-reminder";

const olya = { month: 1, day: 14, year: 1992, remindDaysBefore: 3 };

describe("dueOn", () => {
  it("is due on the day and the chosen number of days ahead", () => {
    expect(dueOn(olya, "2027-01-14")).toEqual({
      daysUntil: 0,
      date: "2027-01-14",
      years: 35,
    });
    expect(dueOn(olya, "2027-01-11")).toMatchObject({
      daysUntil: 3,
      date: "2027-01-14",
    });
    expect(dueOn(olya, "2027-01-13")).toBeNull();
    expect(dueOn({ ...olya, remindDaysBefore: null }, "2027-01-11")).toBeNull();
  });

  it("looks over the new year and knows February 29", () => {
    const newYear = { month: 1, day: 2, year: null, remindDaysBefore: 7 };
    expect(dueOn(newYear, "2026-12-26")?.date).toBe("2027-01-02");
    const leap = { month: 2, day: 29, year: 2000, remindDaysBefore: 1 };
    expect(dueOn(leap, "2027-02-28")?.daysUntil).toBe(0);
    expect(dueOn(leap, "2028-02-28")?.daysUntil).toBe(1);
  });

  it("waits for the first year", () => {
    expect(dueOn({ ...olya, year: 2030 }, "2027-01-14")).toBeNull();
  });
});

describe("reminderAttempt", () => {
  const at = (hours: number, remindedOn: string | null, remindFailures = 0) =>
    reminderAttempt({ remindedOn, remindFailures }, "2027-01-14", hours * 60);

  it("goes out from 09:00 to 21:00, once a day", () => {
    expect(at(8.9, null)).toBeNull();
    expect(at(9, null)).toBe(0);
    expect(at(20, "2026-01-14")).toBe(0);
    expect(at(21, null)).toBeNull();
    expect(at(10, "2027-01-14")).toBeNull();
  });

  it("tries a failed one again, three times in all", () => {
    expect(at(10, "2027-01-14", 1)).toBe(1);
    expect(at(10, "2027-01-14", 2)).toBe(2);
    expect(at(10, "2027-01-14", 3)).toBeNull();
  });

  it("starts over on another day", () => {
    expect(at(10, "2027-01-11", 3)).toBe(0);
  });
});

it("doesn't remind of what was only just typed in", () => {
  const saved = (today: string, hour: number) =>
    remindedOnSave(olya, today, hour * 60);
  expect(saved("2027-01-14", 14)).toEqual({
    remindedOn: "2027-01-14",
    remindFailures: 0,
  });
  expect(saved("2027-01-14", 8)).toEqual({});
  expect(saved("2027-01-12", 14)).toEqual({});
});

it("asks for every day that may be due in some time zone", () => {
  const days = candidateDays("2026-12-26").map(
    ({ month, day }) => `${month}/${day}`,
  );
  expect(days).toEqual(
    expect.arrayContaining(["12/25", "12/26", "12/27", "12/30", "1/2", "1/3"]),
  );
  expect(days).not.toContain("1/14");
  expect(candidateDays("2027-02-27")).toContainEqual({ month: 2, day: 29 });
});

describe("dateReminderMessage", () => {
  const url = "https://app.example/calendar/dates/1";

  it("says what, when and how many years", () => {
    const message = dateReminderMessage(
      { title: "Olya", kind: "BIRTHDAY" },
      { daysUntil: 0, date: "2027-01-14", years: 35 },
      url,
    );
    expect(message.telegram).toBe("🎂 <b>Olya</b>\nBirthday today · Turns 35");
    expect(message.email.subject).toBe("🎂 Olya — birthday today");
    expect(message.email.text).toContain(url);
  });

  it("names the day ahead", () => {
    const say = (daysUntil: number, kind: "ANNIVERSARY" | "OTHER") =>
      dateReminderMessage(
        { title: "Us", kind },
        { daysUntil, date: "2027-01-14", years: null },
        url,
      ).telegram.split("\n")[1];
    expect(say(3, "ANNIVERSARY")).toBe("Anniversary in 3 days, Thu, Jan 14");
    expect(say(1, "OTHER")).toBe("Tomorrow, Thu, Jan 14");
  });

  it("escapes the name", () => {
    const message = dateReminderMessage(
      { title: "Tom & <Jerry>", kind: "OTHER" },
      { daysUntil: 0, date: "2027-01-14", years: null },
      url,
    );
    expect(message.telegram).toContain("<b>Tom &amp; &lt;Jerry&gt;</b>");
    expect(message.email.html).toContain("Tom &amp; &lt;Jerry&gt;");
    expect(message.email.subject).toContain("Tom & <Jerry>");
  });
});
