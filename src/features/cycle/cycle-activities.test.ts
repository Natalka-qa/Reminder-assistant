import { describe, expect, it } from "vitest";
import {
  ACTIVITY_GROUPS,
  DEFAULT_ACTIVITY_GROUPS,
  activityOf,
} from "./cycle-activities";

const ALL = ACTIVITY_GROUPS.map(({ key }) => key);
const of = (title: string) => activityOf(title, ALL, []);

describe("activityOf", () => {
  it.each([
    ["Визит к гинекологу", "DOCTOR"],
    ["Прийом у гінеколога", "DOCTOR"],
    ["Gynaecologist appointment", "DOCTOR"],
    ["Cita con la ginecóloga", "DOCTOR"],
    ["Сдать анализ мочи", "DOCTOR"],
    ["Аналіз сечі", "DOCTOR"],
    ["УЗИ малого таза", "DOCTOR"],
    ["Pap smear", "DOCTOR"],
    ["Бассейн с Олей", "WATER"],
    ["Плавание", "WATER"],
    ["В баню", "WATER"],
    ["На море", "WATER"],
    ["Spa day", "WATER"],
    ["Piscina", "WATER"],
    ["Natación", "WATER"],
    ["Массаж спины", "BODY"],
    ["Масаж", "BODY"],
    ["Лазерная эпиляция", "BODY"],
    ["Шугаринг", "BODY"],
    ["Depilación láser", "BODY"],
    ["Bikini wax", "BODY"],
    ["Танцы", "EFFORT"],
    ["Morning workout", "EFFORT"],
    ["Поход в горы", "EFFORT"],
    ["Фотосессия", "PLANS"],
    ["Beach with friends", "PLANS"],
  ])("%s", (title, group) => {
    expect(of(title)).toBe(group);
  });

  it.each([
    "Сходить в банк",
    "Buy a spare lamp",
    "Search for a flat",
    "Купить лазерный принтер",
    "Выбрать дату встречи",
    "Аналіз ринку",
    "Анализ крови",
    "Call mom",
    "Season tickets",
  ])("leaves %s alone", (title) => {
    expect(of(title)).toBeNull();
  });

  it("only looks at the groups switched on", () => {
    expect(activityOf("Танцы", DEFAULT_ACTIVITY_GROUPS, [])).toBeNull();
    expect(activityOf("Массаж", [], [])).toBeNull();
  });

  it("knows the user's own words", () => {
    const own = (title: string, word: string) => activityOf(title, [], [word]);
    expect(own("Pilates at 9", "pilates")).toBe("CUSTOM");
    expect(own("Йога с Аней", "йога")).toBe("CUSTOM");
    expect(own("Отбеливание зубов", "зубов отбелив")).toBe("CUSTOM");
    // A short word only as a whole one.
    expect(own("Catch up", "cat")).toBeNull();
    expect(own("Anything", "!!")).toBeNull();
  });
});
