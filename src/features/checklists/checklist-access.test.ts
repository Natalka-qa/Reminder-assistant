import { describe, expect, it } from "vitest";
import { activeLists, archivedLists, personalView } from "./checklist-access";

const day = (value: number) => new Date(Date.UTC(2026, 11, value));

const row = {
  id: "gifts",
  userId: "owner",
  title: "Gifts",
  pinned: true,
  sortOrder: 3,
  archivedAt: day(1),
  seenAt: null,
  notify: false,
  members: [] as {
    pinned: boolean;
    sortOrder: number;
    archivedAt: Date | null;
    seenAt: Date | null;
    notify: boolean;
  }[],
};

describe("personalView", () => {
  it("gives the owner the list's own pin, order and archive", () => {
    expect(personalView("owner", row)).toEqual({
      id: "gifts",
      userId: "owner",
      title: "Gifts",
      pinned: true,
      sortOrder: 3,
      archivedAt: day(1),
      seenAt: null,
      notify: false,
      role: "owner",
    });
  });

  it("gives a member theirs, whatever the owner's are", () => {
    const view = personalView("member", {
      ...row,
      members: [
        {
          pinned: false,
          sortOrder: 0,
          archivedAt: null,
          seenAt: day(2),
          notify: true,
        },
      ],
    });
    expect(view).toMatchObject({
      title: "Gifts",
      pinned: false,
      sortOrder: 0,
      archivedAt: null,
      seenAt: day(2),
      notify: true,
      role: "member",
    });
  });

  it("refuses anyone else", () => {
    expect(() => personalView("stranger", row)).toThrow();
  });
});

describe("activeLists / archivedLists", () => {
  const lists = [
    { id: "b", sortOrder: 1, createdAt: day(1), archivedAt: null },
    { id: "old", sortOrder: 0, createdAt: day(1), archivedAt: day(2) },
    { id: "a2", sortOrder: 0, createdAt: day(3), archivedAt: null },
    { id: "a1", sortOrder: 0, createdAt: day(2), archivedAt: null },
    { id: "new", sortOrder: 0, createdAt: day(1), archivedAt: day(5) },
  ];

  it("orders own and shared lists together, the older first on a tie", () => {
    expect(activeLists(lists).map((list) => list.id)).toEqual([
      "a1",
      "a2",
      "b",
    ]);
  });

  it("shows the latest archived first", () => {
    expect(archivedLists(lists).map((list) => list.id)).toEqual(["new", "old"]);
  });
});
