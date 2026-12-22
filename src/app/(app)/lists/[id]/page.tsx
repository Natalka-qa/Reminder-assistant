import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { verifySession, getCurrentUser } from "@/lib/auth/dal";
import { checklistService } from "@/features/checklists/checklist.service";
import { checklistNewsService } from "@/features/checklists/checklist-news.service";
import { checklistSharingService } from "@/features/checklists/checklist-sharing.service";
import { updateChecklistAction } from "@/features/checklists/actions";
import { progressLabel } from "@/features/checklists/checklist-items";
import { editorProps } from "@/features/checklists/checklist-view";
import { ChecklistEditor } from "@/components/checklists/checklist-editor";
import { ChecklistEndActions } from "@/components/checklists/checklist-end-actions";
import { ChecklistPeople } from "@/components/checklists/checklist-people";
import { ChecklistForm } from "@/components/checklists/checklist-form";
import { checklistShareText } from "@/features/checklists/share-text";

// sprint-25-tasks.md S25-02 — one list: its items (tick, add, edit, drag),
// who it's shared with (S27-02), then Rename, Send as text, Pin, Archive,
// Delete. Rename and Delete are the owner's.
export default async function ListPage({ params }: PageProps<"/lists/[id]">) {
  await verifySession();
  const user = await getCurrentUser();
  if (!user) notFound();

  const { id } = await params;
  const [list, sharing] = await Promise.all([
    checklistService.getOne(user.id, id),
    checklistSharingService.getSharing(user.id, id),
  ]);
  if (!list || !sharing) notFound();
  const isOwner = list.role === "owner";

  const isShared = sharing.role === "member" || sharing.members.length > 0;
  const telegram = isShared
    ? await checklistNewsService.getSetting(user.id, list.notify)
    : null;

  const editor = editorProps(list, user);

  return (
    <div className="flex max-w-[560px] flex-col gap-7">
      <div className="flex flex-col gap-2">
        <Link
          href="/lists"
          className="text-accent-text -ml-1 flex min-h-11 items-center gap-0.5 self-start text-sm font-semibold"
        >
          <ChevronLeft aria-hidden className="size-4" strokeWidth={2} />
          Lists
        </Link>
        <h1 className="font-display flex items-baseline gap-3 text-[40px] leading-[1.04] font-light break-words">
          <span aria-hidden className="text-[32px]">
            {list.icon}
          </span>
          <span className="min-w-0">{list.title}</span>
        </h1>
        <p className="text-tasks-meta text-[15px] tabular-nums">
          {list.archivedAt ? "Archived · " : ""}
          {list.progress.total === 0
            ? "No items yet"
            : `${progressLabel(list.progress)} done`}
        </p>
      </div>

      <ChecklistEditor {...editor} />

      <ChecklistPeople
        checklistId={list.id}
        title={list.title}
        sharing={sharing}
        telegram={telegram}
      />

      {isOwner && (
        <details className="group">
          <summary className="text-accent-text min-h-11 cursor-pointer py-2 text-sm font-semibold">
            Rename, icon or currency
          </summary>
          <div className="mt-3">
            <ChecklistForm
              action={updateChecklistAction.bind(null, list.id)}
              initial={{
                title: list.title,
                icon: list.icon,
                currency: list.currency,
              }}
              submitLabel="Save"
            />
          </div>
        </details>
      )}

      <ChecklistEndActions
        checklistId={list.id}
        title={list.title}
        pinned={list.pinned}
        archived={list.archivedAt !== null}
        canDelete={isOwner}
        shared={isOwner && isShared}
        shareText={checklistShareText(list)}
      />
    </div>
  );
}
