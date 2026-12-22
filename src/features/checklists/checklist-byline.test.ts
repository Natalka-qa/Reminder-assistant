import { describe, expect, it } from "vitest";
import { hasNews, itemByline, itemNews } from "./checklist-byline";
import { itemDateLabel } from "./item-date";

const anna = { id: "anna", label: "Anna" };
const boris = { id: "boris", label: "Boris" };
const context = { viewerId: "anna", timezone: "Europe/Madrid", icon: "✨" };
const item = {
  checked: false,
  priceCents: null,
  addedBy: boris,
  checkedBy: null,
  checkedAt: null,
};
const ticked = {
  ...item,
  checked: true,
  checkedBy: boris,
  // Already the 23rd in Madrid.
  checkedAt: new Date("2026-12-22T23:30:00Z"),
};

describe("itemByline", () => {
  it("says who added it, but not the viewer's own", () => {
    expect(itemByline(item, context)).toBe("Added by Boris");
    expect(itemByline({ ...item, addedBy: anna }, context)).toBeNull();
    expect(itemByline({ ...item, addedBy: null }, context)).toBeNull();
  });

  it("says who bought it and the viewer's day it was", () => {
    expect(itemByline(ticked, context)).toBe("Bought by Boris · Dec 23");
    expect(itemByline({ ...ticked, checkedBy: anna }, context)).toBe(
      "Bought by you · Dec 23",
    );
  });

  it("says Done where nothing is bought", () => {
    const packing = { ...context, icon: "🧳" };
    expect(itemByline(ticked, packing)).toBe("Done by Boris · Dec 23");
    expect(itemByline({ ...ticked, priceCents: 500 }, packing)).toBe(
      "Bought by Boris · Dec 23",
    );
  });

  it("says nothing about items ticked before it was kept", () => {
    expect(itemByline({ ...ticked, checkedBy: null }, context)).toBeNull();
  });
});

describe("itemDateLabel", () => {
  it("adds the year only when it isn't this one", () => {
    expect(itemDateLabel("2026-12-26", "2026-12-22")).toBe("Sat, Dec 26");
    expect(itemDateLabel("2027-01-09", "2026-12-22")).toBe("Sat, Jan 9, 2027");
  });
});

// S27-04
describe("what's new", () => {
  const at = (hour: number) => new Date(Date.UTC(2026, 11, 22, hour));
  const added = {
    ...item,
    createdAt: at(1),
    editedAt: null,
    editedBy: null,
  };

  it("is the last thing someone else did", () => {
    expect(itemNews(added, context)).toEqual({
      at: at(1).toISOString(),
      label: "Added by Boris",
    });
    const edited = { ...added, editedAt: at(3), editedBy: boris };
    expect(itemNews(edited, context)?.label).toBe("Edited by Boris");
    expect(
      itemNews({ ...edited, checkedAt: at(4), checkedBy: boris }, context)
        ?.label,
    ).toBe("Bought by Boris · Dec 22");
  });

  it("is never one's own", () => {
    const mine = {
      ...added,
      addedBy: anna,
      editedAt: at(3),
      editedBy: anna,
    };
    expect(itemNews(mine, context)).toBeNull();
  });

  it("counts from the last visit", () => {
    const marks = [
      {
        createdAt: at(1),
        addedById: "boris",
        checkedAt: null,
        checkedById: null,
        editedAt: at(3),
        editedById: "anna",
      },
    ];
    expect(hasNews(marks, "anna", at(0))).toBe(true);
    expect(hasNews(marks, "anna", at(1))).toBe(false);
    expect(hasNews(marks, "boris", at(2))).toBe(true);
    expect(hasNews(marks, "anna", null)).toBe(false);
  });
});
