import "server-only";
import { z } from "zod";
import { runInTransaction } from "@/lib/db/transaction";
import { env } from "@/lib/env";
import {
  inviteButtons,
  inviteMessage,
} from "@/lib/telegram/checklist-messages";
import { sendTelegramMessage } from "@/lib/telegram/send-telegram-message";
import { isTelegramEnabled } from "@/lib/telegram/telegram.config";
import { personLabel } from "./checklist-access";
import {
  ChecklistInviteError,
  ChecklistNotFoundError,
  ChecklistOwnerOnlyError,
} from "./checklist.errors";
import { checklistRepository } from "./checklist.repository";
import { checklistSharingRepository } from "./checklist-sharing.repository";

// sprint-27-tasks.md S27-02 — sharing a list: the owner invites by email,
// the person joins or declines, leaves, or is removed.

/** People and open invitations on one list, besides its owner. */
export const CHECKLIST_PEOPLE_MAX = 10;

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

type Me = { id: string; email: string };

async function requireOwner(userId: string, checklistId: string) {
  const list = await checklistRepository.findAccessibleOne(userId, checklistId);
  if (!list) throw new ChecklistNotFoundError();
  if (list.userId !== userId) throw new ChecklistOwnerOnlyError();
  return list;
}

/** An invitation, only if it's to this person's email. */
async function requireMyInvite(me: Me, inviteId: string) {
  const invite = await checklistSharingRepository.findInvite(inviteId);
  if (!invite || invite.email !== me.email.toLowerCase()) {
    throw new ChecklistInviteError("This invitation is no longer open.");
  }
  return invite;
}

async function removeMember(checklistId: string, userId: string) {
  await runInTransaction(async (tx) => {
    const { count } = await checklistSharingRepository.deleteMember(
      checklistId,
      userId,
      tx,
    );
    // Not a member — the owner, say, whose tasks keep their link.
    if (count === 0) return;
    await checklistSharingRepository.unlinkTasks(checklistId, userId, tx);
    await checklistRepository.touch(checklistId, tx);
  });
}

export const checklistSharingService = {
  /**
   * Who a list is shared with, for someone who can open it. Emails, open
   * invitations and contacts to suggest are the owner's only.
   */
  async getSharing(userId: string, checklistId: string) {
    const list = await checklistRepository.findAccessibleOne(
      userId,
      checklistId,
    );
    if (!list) return null;
    const people = await checklistSharingRepository.findPeople(checklistId);
    if (list.userId !== userId) {
      return {
        role: "member" as const,
        owner: personLabel(people.user),
        others: people.members
          .filter(({ user }) => user.id !== userId)
          .map(({ user }) => user.name?.trim() || "Someone else"),
      };
    }
    const members = people.members.map(({ user }) => ({
      id: user.id,
      label: personLabel(user),
      email: user.email,
    }));
    const taken = new Set([
      ...members.map((member) => member.email.toLowerCase()),
      ...people.invites.map((invite) => invite.email),
    ]);
    const contacts = await checklistSharingRepository.findContacts(userId);
    return {
      role: "owner" as const,
      members,
      invites: people.invites,
      contacts: contacts.filter(({ email }) => !taken.has(email.toLowerCase())),
    };
  },

  /**
   * Invites an email. The result is the same whether or not it has an
   * account; `created` false — it was already invited.
   */
  async invite(me: Me, checklistId: string, rawEmail: unknown) {
    await requireOwner(me.id, checklistId);
    const parsed = emailSchema.safeParse(rawEmail);
    if (!parsed.success) {
      throw new ChecklistInviteError("Enter an email like name@example.com.");
    }
    const email = parsed.data;
    if (email === me.email.toLowerCase()) {
      throw new ChecklistInviteError("That's your own email.");
    }
    const { members, invites } =
      await checklistSharingRepository.findPeople(checklistId);
    if (members.some(({ user }) => user.email.toLowerCase() === email)) {
      throw new ChecklistInviteError("They're already on this list.");
    }
    if (invites.some((invite) => invite.email === email)) {
      return { email, created: false };
    }
    if (members.length + invites.length >= CHECKLIST_PEOPLE_MAX) {
      throw new ChecklistInviteError(
        `A list is shared with up to ${CHECKLIST_PEOPLE_MAX} people.`,
      );
    }
    const created = await checklistSharingRepository.createInvite(
      checklistId,
      email,
    );
    return { email, created };
  },

  /**
   * Tells the person in Telegram, if they have an account with a chat. Run
   * after the response, so its time doesn't give away who does.
   */
  async notifyInvited(ownerLabel: string, checklistId: string, email: string) {
    if (!isTelegramEnabled()) return;
    const person = await checklistSharingRepository.findTelegramChat(email);
    if (!person?.telegramChatId) return;
    const invite = (
      await checklistSharingRepository.findInvitesFor(email)
    ).find((value) => value.checklistId === checklistId);
    if (!invite) return;
    await sendTelegramMessage(
      person.telegramChatId,
      inviteMessage(ownerLabel, invite.checklist),
      inviteButtons(env.AUTH_URL),
      { html: true },
    );
  },

  async cancelInvite(userId: string, inviteId: string) {
    const invite = await checklistSharingRepository.findInvite(inviteId);
    if (!invite || invite.checklist.userId !== userId) return;
    await checklistSharingRepository.deleteInvite(inviteId);
    return invite.checklistId;
  },

  async removeMember(userId: string, checklistId: string, memberId: string) {
    await requireOwner(userId, checklistId);
    await removeMember(checklistId, memberId);
  },

  async leave(userId: string, checklistId: string) {
    await removeMember(checklistId, userId);
  },

  /** Invitations waiting for this person — on the Lists screen. */
  async getInvites(me: Me) {
    const invites = await checklistSharingRepository.findInvitesFor(
      me.email.toLowerCase(),
    );
    return invites.map(({ id, checklist }) => ({
      id,
      title: checklist.title,
      icon: checklist.icon,
      from: personLabel(checklist.user),
      fromEmail: checklist.user.email,
    }));
  },

  /** Joins: the list is theirs to open, at the end of their lists. */
  async accept(me: Me, inviteId: string) {
    const { checklistId } = await requireMyInvite(me, inviteId);
    const now = new Date();
    await runInTransaction(async (tx) => {
      // Cancelled a moment ago — no way in.
      if (!(await checklistSharingRepository.deleteInvite(inviteId, tx))) {
        throw new ChecklistInviteError("This invitation is no longer open.");
      }
      await checklistSharingRepository.addMember(
        checklistId,
        me.id,
        await checklistRepository.nextSortOrder(me.id, tx),
        now,
        tx,
      );
      await checklistSharingRepository.startOwnerSeen(checklistId, now, tx);
      await checklistRepository.touch(checklistId, tx);
    });
    return checklistId;
  },

  async decline(me: Me, inviteId: string) {
    await requireMyInvite(me, inviteId);
    await checklistSharingRepository.deleteInvite(inviteId);
  },
};
