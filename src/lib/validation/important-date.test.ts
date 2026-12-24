import { describe, expect, it } from "vitest";
import { importantDateInputSchema } from "./important-date";

// As FormData gives them: strings.
const form = {
  title: " Olya ",
  kind: "BIRTHDAY",
  day: "14",
  month: "1",
  year: "1992",
  remindDaysBefore: "3",
};

function errorOf(change: Partial<Record<keyof typeof form, unknown>>) {
  const parsed = importantDateInputSchema.safeParse({ ...form, ...change });
  const issue = parsed.error?.issues[0];
  return issue && { field: issue.path[0], message: issue.message };
}

describe("importantDateInputSchema", () => {
  it("reads the form", () => {
    expect(importantDateInputSchema.parse(form)).toEqual({
      title: "Olya",
      kind: "BIRTHDAY",
      day: 14,
      month: 1,
      year: 1992,
      remindDaysBefore: 3,
    });
  });

  it("takes an empty year and no early reminder as none", () => {
    expect(
      importantDateInputSchema.parse({
        ...form,
        year: "",
        remindDaysBefore: "",
      }),
    ).toMatchObject({ year: null, remindDaysBefore: null });
  });

  it("says which field is wrong", () => {
    expect(errorOf({ title: "  " })).toEqual({
      field: "title",
      message: "Give the date a name.",
    });
    expect(errorOf({ title: null })?.field).toBe("title");
    expect(errorOf({ day: "" })).toEqual({
      field: "day",
      message: "Enter the day.",
    });
    expect(errorOf({ year: "92" })?.field).toBe("year");
    expect(errorOf({ year: "abc" })?.field).toBe("year");
    expect(errorOf({ remindDaysBefore: "5" })?.field).toBe("remindDaysBefore");
  });

  it("refuses a day the month doesn't have", () => {
    expect(errorOf({ day: "31", month: "4" })).toEqual({
      field: "day",
      message: "There's no such day in that month.",
    });
    expect(errorOf({ day: "29", month: "2", year: "2023" })?.message).toBe(
      "There was no February 29 in 2023.",
    );
    expect(errorOf({ day: "29", month: "2", year: "" })).toBeUndefined();
  });
});
