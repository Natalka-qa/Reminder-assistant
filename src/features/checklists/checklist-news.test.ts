import { describe, expect, it } from "vitest";
import { listNewsMessage } from "@/lib/telegram/checklist-messages";
import { newsChanges, newsSince } from "./checklist-news";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 22, 10, minute));
const anna = { id: "anna", name: "Anna", email: "anna@example.com" };
const boris = { id: "boris", name: "Boris", email: "boris@example.com" };
const vera = { id: "vera", name: null, email: "vera@example.com" };

describe("newsSince", () => {
  const person = {
    notify: true,
    archivedAt: null,
    seenAt: at(0),
    notifiedAt: null as Date | null,
  };

  it("counts from the last visit or message, whichever is later", () => {
    expect(newsSince(person, at(1))).toEqual(at(0));
    expect(newsSince({ ...person, notifiedAt: at(5) }, at(40))).toEqual(at(5));
    expect(
      newsSince({ ...person, seenAt: at(20), notifiedAt: at(5) }, at(40)),
    ).toEqual(at(20));
  });

  it("waits half an hour after a message", () => {
    const told = { ...person, notifiedAt: at(5) };
    expect(newsSince(told, at(34))).toBeNull();
    expect(newsSince(told, at(35))).toEqual(at(5));
  });

  it("is silent when off, archived or never opened", () => {
    expect(newsSince({ ...person, notify: false }, at(1))).toBeNull();
    expect(newsSince({ ...person, archivedAt: at(0) }, at(1))).toBeNull();
    expect(newsSince({ ...person, seenAt: null }, at(1))).toBeNull();
  });
});

describe("newsChanges", () => {
  type Person = typeof anna | typeof vera;
  const item = (
    text: string,
    added: [Person, number],
    more: { checked?: [Person, number]; edited?: [Person, number] } = {},
  ) => ({
    text,
    priceCents: null,
    addedBy: added[0],
    addedById: added[0].id,
    createdAt: at(added[1]),
    checkedBy: more.checked?.[0] ?? null,
    checkedById: more.checked?.[0].id ?? null,
    checkedAt: more.checked ? at(more.checked[1]) : null,
    editedBy: more.edited?.[0] ?? null,
    editedById: more.edited?.[0].id ?? null,
    editedAt: more.edited ? at(more.edited[1]) : null,
  });
  const gifts = { userId: "anna", icon: "🎁" };
  const items = [
    item("Old", [boris, 1]),
    item("Mine", [anna, 9]),
    item("Candle", [boris, 6]),
    item("Lego", [anna, 1], { checked: [boris, 7] }),
    item("Book", [boris, 8]),
    item("Scarf", [boris, 6], { edited: [vera, 9] }),
  ];

  it("groups what others did since then", () => {
    expect(newsChanges(gifts, items, "anna", at(5))).toEqual([
      { who: "Boris", verb: "added", items: ["Candle", "Book"] },
      { who: "Boris", verb: "bought", items: ["Lego"] },
      { who: "vera@example.com", verb: "edited", items: ["Scarf"] },
    ]);
  });

  it("hides one member's email from another", () => {
    expect(newsChanges(gifts, items, "boris", at(5))).toContainEqual({
      who: "someone else",
      verb: "edited",
      items: ["Scarf"],
    });
  });

  it("leaves out what the person has ticked themselves since", () => {
    const ticked = item("Lego", [boris, 6], { checked: [anna, 7] });
    expect(newsChanges(gifts, [ticked], "anna", at(5))).toEqual([]);
  });

  it("ticks off where nothing is bought", () => {
    const trip = { ...gifts, icon: "🎒" };
    expect(newsChanges(trip, items, "anna", at(5))[1].verb).toBe("ticked off");
  });
});

describe("listNewsMessage", () => {
  it("escapes names and cuts a long line", () => {
    expect(
      listNewsMessage({ title: "Tom & Co", icon: "✨" }, [
        { who: "someone else", verb: "bought", items: ["<b>Lego"] },
        {
          who: "Boris",
          verb: "added",
          items: ["1", "2", "3", "4", "5", "6", "7"],
        },
      ]),
    ).toBe(
      "✨ <b>Tom &amp; Co</b>\nSomeone else bought &lt;b&gt;Lego\nBoris added 1, 2, 3, 4, 5 and 2 more",
    );
  });
});
