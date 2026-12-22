"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  acceptChecklistInviteAction,
  declineChecklistInviteAction,
} from "@/features/checklists/sharing-actions";
import type { ChecklistActionState } from "@/features/checklists/actions";
import { Button } from "@/components/ui/button";

// sprint-27-tasks.md S27-02 — on top of Lists: lists others want to share
// with this person. The sender's email is shown, so a name alone can't
// pass for someone they know.

type Invite = {
  id: string;
  title: string;
  icon: string;
  from: string;
  fromEmail: string;
};

export function ChecklistInvites({ invites }: { invites: Invite[] }) {
  if (invites.length === 0) return null;
  return (
    <section aria-label="Invitations" className="flex flex-col gap-3">
      {invites.map((invite) => (
        <InviteCard key={invite.id} invite={invite} />
      ))}
    </section>
  );
}

function InviteCard({ invite }: { invite: Invite }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function answer(action: () => Promise<ChecklistActionState>, done: string) {
    startTransition(async () => {
      const result = await action();
      if (result.status === "error") {
        toast.error(result.message);
        router.refresh();
      } else toast.success(done);
    });
  }

  return (
    <div className="bg-surface border-border flex flex-col gap-3 rounded-[18px] border px-5 py-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="w-7 shrink-0 text-center text-[20px]">
          {invite.icon}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-text-primary text-[15.5px] break-words">
            {invite.from} shared {invite.title} with you
          </p>
          {invite.from !== invite.fromEmail && (
            <p className="text-tasks-meta truncate text-[13px]">
              {invite.fromEmail}
            </p>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          disabled={pending}
          className="h-11 px-5"
          onClick={() =>
            answer(
              () => acceptChecklistInviteAction(invite.id),
              `${invite.title} is on your lists`,
            )
          }
        >
          Join
        </Button>
        <Button
          variant="secondary"
          disabled={pending}
          className="h-11 px-5"
          onClick={() =>
            answer(
              () => declineChecklistInviteAction(invite.id),
              "Invitation declined",
            )
          }
        >
          Decline
        </Button>
      </div>
    </div>
  );
}
