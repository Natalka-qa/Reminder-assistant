"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Share } from "lucide-react";
import { UNDO_BUTTON_CLASS } from "@/lib/undo-toast";
import { Button } from "@/components/ui/button";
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
import {
  archiveChecklistAction,
  deleteChecklistAction,
  setChecklistPinnedAction,
  unarchiveChecklistAction,
} from "@/features/checklists/actions";

// sprint-25-tasks.md S25-02 — under a list: Send as text (Share list until S27-02),
// Pin to Home (решение 3), Archive (items kept, it can come back from
// Lists) and Delete, after asking.
export function ChecklistEndActions({
  checklistId,
  title,
  pinned,
  archived,
  shareText,
  canDelete,
  shared,
}: {
  checklistId: string;
  title: string;
  pinned: boolean;
  archived: boolean;
  /** The list as plain text (share-text.ts). */
  shareText: string;
  /** S27-02 — the owner's; a member leaves instead (checklist-people). */
  canDelete: boolean;
  /** Others have it too: deleting takes it from them. */
  shared: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  // A phone's share sheet (Notes, Telegram, WhatsApp, Mail) where there is
  // one; otherwise the clipboard.
  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: shareText });
        return;
      } catch (error) {
        // Closed the sheet: nothing to do.
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      toast.success("List copied");
    } catch {
      toast.error("Couldn't copy the list");
    }
  }

  function togglePin() {
    startTransition(async () => {
      const result = await setChecklistPinnedAction(checklistId, !pinned);
      if (result.status === "error") toast.error(result.message);
      else toast.success(pinned ? "Unpinned from Home" : "Pinned to Home");
    });
  }

  function toggleArchive() {
    startTransition(async () => {
      const result = archived
        ? await unarchiveChecklistAction(checklistId)
        : await archiveChecklistAction(checklistId);
      if (result.status === "error") {
        toast.error(result.message);
        return;
      }
      if (archived) {
        toast.success(`${title} is back on your lists`);
        return;
      }
      toast.success(`Archived ${title}`, {
        duration: 10_000,
        classNames: { actionButton: UNDO_BUTTON_CLASS },
        action: {
          label: "Undo",
          onClick: async () => {
            await unarchiveChecklistAction(checklistId);
            router.refresh();
          },
        },
      });
      router.push("/lists");
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteChecklistAction(checklistId);
      if (result?.status === "error") toast.error(result.message);
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={share} className="h-11 px-5">
        <Share aria-hidden className="size-4" strokeWidth={2} />
        Send as text
      </Button>
      {!archived && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={togglePin}
          className="h-11 px-5"
        >
          {pinned ? "Unpin from Home" : "Pin to Home"}
        </Button>
      )}
      <Button
        variant="secondary"
        disabled={pending}
        onClick={toggleArchive}
        className="h-11 px-5"
      >
        {archived ? "Restore list" : "Archive"}
      </Button>
      {canDelete && (
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button variant="ghost" className="text-overdue-ink h-11 px-5" />
            }
            disabled={pending}
          >
            Delete
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {title}?</AlertDialogTitle>
              <AlertDialogDescription>
                Every item goes too, and tasks linked to it lose the link.
                {shared && " Everyone it's shared with loses it as well."} To
                keep it, archive it instead.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={pending}
                onClick={remove}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
