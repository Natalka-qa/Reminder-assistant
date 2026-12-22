"use client";

import { useId, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  cancelChecklistInviteAction,
  inviteToChecklistAction,
  leaveChecklistAction,
  removeChecklistMemberAction,
} from "@/features/checklists/sharing-actions";
import {
  setChecklistNotifyAction,
  type ChecklistActionState,
} from "@/features/checklists/actions";
import {
  suggestContacts,
  type Contact,
} from "@/features/checklists/contact-suggestions";
import { Button } from "@/components/ui/button";
import { GroupedRows } from "@/components/ui/grouped-rows";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SwitchTrack } from "@/components/ui/switch-track";
import { SectionLabel } from "@/components/ui/section-label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// sprint-27-tasks.md S27-02 — under a list, who it's shared with. The owner
// invites by email, cancels an invitation or removes someone; a member
// sees who else is there and can leave.

type Sharing =
  | {
      role: "owner";
      members: { id: string; label: string; email: string }[];
      invites: { id: string; email: string }[];
      /** People the owner already shares a list with (A1). */
      contacts: Contact[];
    }
  | { role: "member"; owner: string; others: string[] };

export function ChecklistPeople({
  checklistId,
  title,
  sharing,
  telegram,
}: {
  checklistId: string;
  title: string;
  sharing: Sharing;
  /** null — not shared yet, or the bot isn't set up. */
  telegram: { connected: boolean; notify: boolean } | null;
}) {
  const news = telegram && (
    <TelegramNews checklistId={checklistId} {...telegram} />
  );
  if (sharing.role === "member") {
    return (
      <section className="flex flex-col items-start gap-3">
        <SectionLabel>Shared list</SectionLabel>
        <p className="text-text-primary text-[15px]">
          {sharing.owner} shares it with you
          {sharing.others.length > 0 && ` and ${sharing.others.join(", ")}`}.
          Everyone can add, edit and tick off items.
        </p>
        {news}
        <ConfirmButton
          label="Leave list"
          title={`Leave ${title}?`}
          description={`It goes from your lists, and your tasks linked to it lose the link. To come back, ask ${sharing.owner} to invite you again.`}
          action={() => leaveChecklistAction(checklistId)}
        />
      </section>
    );
  }

  const { members, invites, contacts } = sharing;
  if (members.length + invites.length === 0) {
    return (
      <details className="group">
        <summary className="text-accent-text min-h-11 cursor-pointer py-2 text-sm font-semibold">
          Share with…
        </summary>
        <div className="mt-3">
          <InviteForm checklistId={checklistId} contacts={contacts} />
        </div>
      </details>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <SectionLabel>Shared with</SectionLabel>
      <GroupedRows>
        {members.map((member) => (
          <PersonRow
            key={member.id}
            label={member.label}
            hint={member.label === member.email ? undefined : member.email}
          >
            <ConfirmButton
              label="Remove"
              ariaLabel={`Remove ${member.label}`}
              title={`Remove ${member.label}?`}
              description="They can't open this list any more. What they added stays."
              action={() => removeChecklistMemberAction(checklistId, member.id)}
            />
          </PersonRow>
        ))}
        {invites.map((invite) => (
          <PersonRow key={invite.id} label={invite.email} hint="Invited">
            <CancelInvite id={invite.id} email={invite.email} />
          </PersonRow>
        ))}
      </GroupedRows>
      {news}
      <InviteForm checklistId={checklistId} contacts={contacts} />
    </section>
  );
}

/** S27-05 — this person's own switch; the others have theirs. */
function TelegramNews({
  checklistId,
  connected,
  notify,
}: {
  checklistId: string;
  connected: boolean;
  notify: boolean;
}) {
  const [on, setOn] = useOptimistic(notify);
  const [pending, startTransition] = useTransition();
  if (!connected) {
    return (
      <p className="text-tasks-meta text-[13px]">
        <Link href="/settings" className="text-accent-text font-semibold">
          Connect Telegram
        </Link>{" "}
        to hear when others change this list.
      </p>
    );
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          setOn(!on);
          const result = await setChecklistNotifyAction(checklistId, !on);
          if (result.status === "error") toast.error(result.message);
        })
      }
      className="text-text-primary flex min-h-11 items-center gap-3 self-start text-left text-[14px]"
    >
      <SwitchTrack checked={on} />
      Telegram messages about changes
    </button>
  );
}

function PersonRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-border-soft flex items-center gap-3 border-b py-2.5 pr-2 pl-5 last:border-b-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-text-primary truncate text-[15px]">{label}</span>
        {hint && (
          <span className="text-tasks-meta truncate text-[13px]">{hint}</span>
        )}
      </span>
      {children}
    </div>
  );
}

function CancelInvite({ id, email }: { id: string; email: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      disabled={pending}
      aria-label={`Cancel the invitation to ${email}`}
      className="h-11 px-3"
      onClick={() =>
        startTransition(async () => {
          const result = await cancelChecklistInviteAction(id);
          if (result.status === "error") toast.error(result.message);
        })
      }
    >
      Cancel
    </Button>
  );
}

function InviteForm({
  checklistId,
  contacts,
}: {
  checklistId: string;
  contacts: Contact[];
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const suggestions = suggestContacts(contacts, email).filter(
    (contact) => contact.email !== email,
  );

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await inviteToChecklistAction(checklistId, email);
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      setEmail("");
      toast.success("Invitation sent");
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <Label htmlFor={`${id}-email`}>Email they sign in with</Label>
      <div className="flex gap-2">
        <Input
          id={`${id}-email`}
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError("");
          }}
          placeholder="name@example.com"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={`${id}-hint`}
          className="flex-1"
        />
        <Button
          type="submit"
          disabled={pending || !email.trim()}
          className="h-auto min-h-11 px-5"
        >
          {pending ? "Inviting…" : "Invite"}
        </Button>
      </div>
      {suggestions.length > 0 && (
        <ul
          aria-label="People you share lists with"
          className="bg-surface border-border overflow-hidden rounded-[18px] border"
        >
          {suggestions.map((contact) => (
            <li
              key={contact.email}
              className="border-border-soft border-b last:border-b-0"
            >
              <button
                type="button"
                onClick={() => {
                  setEmail(contact.email);
                  setError("");
                }}
                className="hover:bg-tasks-hover flex min-h-11 w-full flex-col justify-center px-5 py-2 text-left"
              >
                <span className="text-text-primary max-w-full truncate text-[15px]">
                  {contact.name ?? contact.email}
                </span>
                {contact.name && (
                  <span className="text-tasks-meta max-w-full truncate text-[13px]">
                    {contact.email}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p id={`${id}-hint`} role="alert" className="text-overdue-ink text-xs">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-tasks-meta text-xs">
          They&rsquo;ll find the invitation in Lists. Once they join, you both
          add, edit and tick off items.
        </p>
      )}
    </form>
  );
}

function ConfirmButton({
  label,
  ariaLabel,
  title,
  description,
  action,
}: {
  label: string;
  ariaLabel?: string;
  title: string;
  description: string;
  action: () => Promise<ChecklistActionState>;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            aria-label={ariaLabel}
            className="text-overdue-ink h-11 px-3"
          />
        }
        disabled={pending}
      >
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await action();
                if (result?.status === "error") toast.error(result.message);
              })
            }
          >
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
