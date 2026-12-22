import { describe, expect, it } from "vitest";
import { splitItems } from "./checklist-items";
import { CURRENCY_CODES } from "./money";
import { checklistShareText, shareItemLine } from "./share-text";

const plain = { note: null, url: null, priceCents: null, checked: false };

describe("checklistShareText", () => {
  it("writes the title, then ☐ / ✓ items in the order given", () => {
    expect(
      checklistShareText({
        title: "Groceries",
        icon: "🛒",
        currency: "EUR",
        items: [
          { ...plain, text: "Milk", note: "2 l" },
          { ...plain, text: "Bread", checked: true },
        ],
      }),
    ).toBe("🛒 Groceries\n☐ Milk — 2 l\n✓ Bread");
  });

  it("adds prices, links and the total when items have prices", () => {
    expect(
      checklistShareText({
        title: "Gifts",
        icon: "🎁",
        currency: "EUR",
        items: [
          {
            ...plain,
            text: "Lego",
            note: "red",
            priceCents: 4999,
            url: "https://amazon.es/lego",
          },
          { ...plain, text: "Book", priceCents: 1250, checked: true },
        ],
      }),
    ).toBe(
      [
        "🎁 Gifts",
        "☐ Lego — red — €49.99 https://amazon.es/lego",
        "✓ Book — €12.50",
        "",
        "Total €62.49 · Left €49.99",
      ].join("\n"),
    );
  });

  it("writes an empty list as its title alone", () => {
    expect(
      checklistShareText({
        title: "Packing",
        icon: "🧳",
        currency: "EUR",
        items: [],
      }),
    ).toBe("🧳 Packing");
  });
});

describe("a shared list pasted back (splitItems)", () => {
  it("gives its items, not the title or the total", () => {
    const text = checklistShareText({
      title: "Gifts",
      icon: "🎁",
      currency: "EUR",
      items: [
        {
          ...plain,
          text: "Lego",
          note: "red",
          priceCents: 4999,
          url: "https://amazon.es/lego",
        },
        { ...plain, text: "Eggs, free range", note: "10" },
        { ...plain, text: "Book", priceCents: 1250, checked: true },
      ],
    });
    expect(splitItems(text)).toEqual([
      {
        text: "Lego",
        note: "red",
        priceCents: 4999,
        url: "https://amazon.es/lego",
      },
      { text: "Eggs, free range", note: "10", priceCents: null, url: null },
      { text: "Book", note: null, priceCents: 1250, url: null },
    ]);
  });

  it("keeps the commas of a one-item list", () => {
    expect(splitItems("📝 Shop\n☐ Eggs, free range")).toMatchObject([
      { text: "Eggs, free range" },
    ]);
  });

  it.each(CURRENCY_CODES)("reads back a %s price", (currency) => {
    const line = shareItemLine(
      { ...plain, text: "Lamp", priceCents: 129950 },
      currency,
    );
    expect(splitItems(line)).toEqual([
      { text: "Lamp", note: null, priceCents: 129950, url: null },
    ]);
  });

  it("takes a list without marks as before", () => {
    expect(splitItems("🛒 Groceries\nMilk")).toMatchObject([
      { text: "🛒 Groceries" },
      { text: "Milk" },
    ]);
  });
});

// sprint-27-tasks.md S27-03
describe("an item's day", () => {
  it("comes before the note", () => {
    expect(
      shareItemLine(
        { ...plain, text: "Concert", note: "row 5", date: "2026-12-26" },
        "EUR",
      ),
    ).toBe("☐ Concert — Sat, Dec 26 — row 5");
  });
});
