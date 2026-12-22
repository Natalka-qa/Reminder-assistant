import { beforeEach, describe, expect, it, vi } from "vitest";
import { checklistRepository } from "./checklist.repository";
import {
  ChecklistNotFoundError,
  ChecklistOwnerOnlyError,
} from "./checklist.errors";
import { checklistService } from "./checklist.service";

// sprint-27-tasks.md S27-01 — who may do what. The database's side of the
// rule (accessibleTo) was checked on the dev branch; here, the service's.

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/transaction", () => ({
  runInTransaction: (run: (tx: undefined) => unknown) => run(undefined),
}));

const OWNER = "owner";
const MEMBER = "member";
const STRANGER = "stranger";

const list = {
  id: "gifts",
  userId: OWNER,
  title: "Gifts",
  icon: "🎁",
  currency: "EUR",
  pinned: false,
  sortOrder: 0,
  archivedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  changedAt: new Date(5000),
  seenAt: null,
};
const membership = {
  pinned: false,
  sortOrder: 0,
  archivedAt: null,
  seenAt: null,
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(checklistRepository, "findAccessibleOne").mockImplementation(((
    userId: string,
  ) =>
    Promise.resolve(
      userId === STRANGER
        ? null
        : { ...list, members: userId === MEMBER ? [membership] : [] },
    )) as never);
  stub("touch");
});

function stub(method: keyof typeof checklistRepository) {
  return vi
    .spyOn(checklistRepository, method)
    .mockResolvedValue(undefined as never);
}

describe("owner-only actions", () => {
  const rename = (userId: string) =>
    checklistService.update(userId, list.id, { title: "Ours" });
  const remove = (userId: string) => checklistService.delete(userId, list.id);

  it("lets the owner rename and delete", async () => {
    const update = stub("update");
    const del = stub("delete");
    await rename(OWNER);
    await remove(OWNER);
    expect(update).toHaveBeenCalledOnce();
    expect(del).toHaveBeenCalledOnce();
  });

  it("refuses a member, and tells a stranger there's no such list", async () => {
    const update = stub("update");
    const del = stub("delete");
    await expect(rename(MEMBER)).rejects.toThrow(ChecklistOwnerOnlyError);
    await expect(remove(MEMBER)).rejects.toThrow(ChecklistOwnerOnlyError);
    await expect(rename(STRANGER)).rejects.toThrow(ChecklistNotFoundError);
    await expect(remove(STRANGER)).rejects.toThrow(ChecklistNotFoundError);
    expect(update).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
  });
});

describe("what a member does", () => {
  it("clears and unchecks items like the owner; a stranger can't", async () => {
    const clear = stub("deleteChecked");
    const uncheck = stub("uncheckAll");
    await checklistService.clearChecked(MEMBER, list.id);
    await checklistService.uncheckAll(MEMBER, list.id);
    expect(clear).toHaveBeenCalledOnce();
    expect(uncheck).toHaveBeenCalledOnce();
    await expect(
      checklistService.clearChecked(STRANGER, list.id),
    ).rejects.toThrow(ChecklistNotFoundError);
    await expect(
      checklistService.addItems(STRANGER, list.id, "Lego"),
    ).rejects.toThrow(ChecklistNotFoundError);
  });

  it("pins and archives for themselves, as a member", async () => {
    const personal = stub("setPersonal");
    const now = new Date();
    await checklistService.setPinned(MEMBER, list.id, true);
    await checklistService.archive(MEMBER, list.id, now);
    const asMember = expect.objectContaining({ id: list.id, role: "member" });
    expect(personal).toHaveBeenCalledWith(MEMBER, asMember, { pinned: true });
    expect(personal).toHaveBeenCalledWith(MEMBER, asMember, {
      archivedAt: now,
    });
  });
});

// S27-04
describe("markSeen", () => {
  it("keeps what was on the screen, not later than the list's change", async () => {
    const personal = stub("setPersonal");
    await checklistService.markSeen(OWNER, list.id, new Date(3000));
    await checklistService.markSeen(OWNER, list.id, new Date(9000));
    expect(personal.mock.calls.map((call) => call[2 as never])).toEqual([
      { seenAt: new Date(3000) },
      { seenAt: new Date(5000) },
    ]);
  });
});
