import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ChecklistInviteError,
  ChecklistNotFoundError,
  ChecklistOwnerOnlyError,
} from "./checklist.errors";
import { checklistRepository } from "./checklist.repository";
import { checklistSharingRepository } from "./checklist-sharing.repository";
import {
  CHECKLIST_PEOPLE_MAX,
  checklistSharingService,
} from "./checklist-sharing.service";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/transaction", () => ({
  runInTransaction: (run: (tx: undefined) => unknown) => run(undefined),
}));

const owner = { id: "owner", email: "Owner@example.com" };
const member = { id: "member", email: "member@example.com" };
const guest = { id: "guest", email: "Guest@example.com" };

function returns(
  repository: object,
  method: string,
  value: unknown,
): ReturnType<typeof vi.fn> {
  return vi
    .spyOn(repository as Record<string, () => unknown>, method)
    .mockResolvedValue(value) as never;
}

function people(invites: string[] = []) {
  returns(checklistSharingRepository, "findPeople", {
    user: { ...owner, name: "Owner" },
    members: [{ user: { ...member, name: null } }],
    invites: invites.map((email) => ({ id: email, email })),
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  returns(checklistRepository, "findAccessibleOne", { userId: owner.id });
  returns(checklistRepository, "nextSortOrder", 4);
  returns(checklistRepository, "touch", {});
  returns(checklistSharingRepository, "startOwnerSeen", {});
  people();
});

describe("invite", () => {
  const invite = (email: string, me = owner) =>
    checklistSharingService.invite(me, "gifts", email);

  it("keeps the email in lowercase", async () => {
    const create = returns(checklistSharingRepository, "createInvite", true);
    expect(await invite("  New@Example.com ")).toEqual({
      email: "new@example.com",
      created: true,
    });
    expect(create).toHaveBeenCalledWith("gifts", "new@example.com");
  });

  it("doesn't invite twice", async () => {
    people(["new@example.com"]);
    const create = returns(checklistSharingRepository, "createInvite", true);
    expect((await invite("new@example.com")).created).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("refuses a bad email, one's own, a member's, and too many", async () => {
    await expect(invite("andriy")).rejects.toThrow(ChecklistInviteError);
    await expect(invite("owner@example.com")).rejects.toThrow("your own");
    await expect(invite("Member@example.com")).rejects.toThrow("already");
    people(
      Array.from(
        { length: CHECKLIST_PEOPLE_MAX - 1 },
        (_, index) => `p${index}@example.com`,
      ),
    );
    await expect(invite("new@example.com")).rejects.toThrow("up to");
  });

  it("is the owner's only", async () => {
    await expect(invite("new@example.com", member)).rejects.toThrow(
      ChecklistOwnerOnlyError,
    );
    returns(checklistRepository, "findAccessibleOne", null);
    await expect(invite("new@example.com", guest)).rejects.toThrow(
      ChecklistNotFoundError,
    );
  });
});

describe("answering an invitation", () => {
  beforeEach(() => {
    returns(checklistSharingRepository, "findInvite", {
      id: "invite",
      checklistId: "gifts",
      email: "guest@example.com",
      checklist: { userId: owner.id },
    });
  });

  it("joins at the end of the person's lists", async () => {
    returns(checklistSharingRepository, "deleteInvite", true);
    const add = returns(checklistSharingRepository, "addMember", {});
    expect(await checklistSharingService.accept(guest, "invite")).toBe("gifts");
    expect(add).toHaveBeenCalledWith(
      "gifts",
      guest.id,
      4,
      expect.any(Date),
      undefined,
    );
  });

  it("isn't open to another email, nor once cancelled", async () => {
    const add = returns(checklistSharingRepository, "addMember", {});
    const remove = returns(checklistSharingRepository, "deleteInvite", false);
    await expect(
      checklistSharingService.accept(member, "invite"),
    ).rejects.toThrow(ChecklistInviteError);
    await expect(
      checklistSharingService.decline(member, "invite"),
    ).rejects.toThrow(ChecklistInviteError);
    expect(remove).not.toHaveBeenCalled();
    await expect(
      checklistSharingService.accept(guest, "invite"),
    ).rejects.toThrow(ChecklistInviteError);
    expect(add).not.toHaveBeenCalled();
  });

  it("can be cancelled by the list's owner only", async () => {
    const remove = returns(checklistSharingRepository, "deleteInvite", true);
    await checklistSharingService.cancelInvite(member.id, "invite");
    expect(remove).not.toHaveBeenCalled();
    await checklistSharingService.cancelInvite(owner.id, "invite");
    expect(remove).toHaveBeenCalledOnce();
  });
});

describe("leaving and removing", () => {
  it("unlinks the person's tasks, and nobody's if they weren't in", async () => {
    const unlink = returns(checklistSharingRepository, "unlinkTasks", {});
    const remove = returns(checklistSharingRepository, "deleteMember", {
      count: 0,
    });
    await checklistSharingService.leave(owner.id, "gifts");
    expect(unlink).not.toHaveBeenCalled();
    remove.mockResolvedValue({ count: 1 });
    await checklistSharingService.leave(member.id, "gifts");
    expect(unlink).toHaveBeenCalledWith("gifts", member.id, undefined);
  });

  it("removing is the owner's only", async () => {
    const remove = returns(checklistSharingRepository, "deleteMember", {
      count: 1,
    });
    await expect(
      checklistSharingService.removeMember(member.id, "gifts", "other"),
    ).rejects.toThrow(ChecklistOwnerOnlyError);
    expect(remove).not.toHaveBeenCalled();
  });
});

describe("getSharing", () => {
  it("gives a member no emails, invitations or contacts", async () => {
    people(["new@example.com"]);
    expect(
      await checklistSharingService.getSharing(member.id, "gifts"),
    ).toEqual({ role: "member", owner: "Owner", others: [] });
  });

  it("suggests the owner only people not on the list yet", async () => {
    returns(checklistSharingRepository, "findContacts", [
      { email: "Member@example.com", name: null },
      { email: "olena@example.com", name: "Olena" },
    ]);
    const sharing = await checklistSharingService.getSharing(owner.id, "gifts");
    expect(sharing).toMatchObject({
      contacts: [{ email: "olena@example.com", name: "Olena" }],
    });
  });
});
