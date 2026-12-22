"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/dal";
import type { ChecklistActionState } from "@/features/checklists/actions";
import { personLabel } from "@/features/checklists/checklist-access";
import {
  ChecklistInviteError,
  ChecklistNotFoundError,
  ChecklistOwnerOnlyError,
} from "@/features/checklists/checklist.errors";
import { checklistSharingService } from "@/features/checklists/checklist-sharing.service";
import { revalidateLists } from "@/features/checklists/revalidate-lists";

// sprint-27-tasks.md S27-02 — sharing a list and answering an invitation.

/** Signed in, runs `run` (→ the list it touched), revalidates. */
async function act(
  run: (user: CurrentUser) => Promise<string | void>,
): Promise<ChecklistActionState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Not signed in." };
  let checklistId: string | void;
  try {
    checklistId = await run(user);
  } catch (error) {
    if (
      error instanceof ChecklistInviteError ||
      error instanceof ChecklistNotFoundError ||
      error instanceof ChecklistOwnerOnlyError
    ) {
      return { status: "error", message: error.message };
    }
    throw error;
  }
  revalidateLists(checklistId ?? undefined);
  return { status: "success" };
}

export async function inviteToChecklistAction(
  checklistId: string,
  email: string,
) {
  return act(async (user) => {
    const invite = await checklistSharingService.invite(
      user,
      checklistId,
      email,
    );
    if (invite.created) {
      after(async () => {
        try {
          await checklistSharingService.notifyInvited(
            personLabel(user),
            checklistId,
            invite.email,
          );
        } catch (error) {
          // The invitation is on their Lists screen anyway.
          console.error("[lists] invitation not sent to Telegram", error);
        }
      });
    }
    return checklistId;
  });
}

export async function cancelChecklistInviteAction(inviteId: string) {
  return act((user) => checklistSharingService.cancelInvite(user.id, inviteId));
}

export async function removeChecklistMemberAction(
  checklistId: string,
  memberId: string,
) {
  return act(async (user) => {
    await checklistSharingService.removeMember(user.id, checklistId, memberId);
    return checklistId;
  });
}

export async function leaveChecklistAction(checklistId: string) {
  const result = await act((user) =>
    checklistSharingService.leave(user.id, checklistId),
  );
  if (result.status === "error") return result;
  redirect("/lists");
}

export async function acceptChecklistInviteAction(inviteId: string) {
  return act((user) => checklistSharingService.accept(user, inviteId));
}

export async function declineChecklistInviteAction(inviteId: string) {
  return act((user) => checklistSharingService.decline(user, inviteId));
}
