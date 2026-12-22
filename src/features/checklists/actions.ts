"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { checklistService } from "@/features/checklists/checklist.service";
import { tellOthers } from "@/features/checklists/checklist-news.service";
import { revalidateLists } from "@/features/checklists/revalidate-lists";
import {
  ChecklistFullError,
  ChecklistNotFoundError,
  ChecklistOwnerOnlyError,
  InvalidChecklistError,
} from "@/features/checklists/checklist.errors";

// sprint-25-tasks.md S25-02 — the Lists screen, one list's screen and the
// new-list form.

export type ChecklistFormState = {
  status: "idle" | "error";
  message?: string;
  field?: string;
};

export type ChecklistActionState =
  { status: "success" } | { status: "error"; message: string };

function known(error: unknown): ChecklistActionState | null {
  if (
    error instanceof ChecklistNotFoundError ||
    error instanceof ChecklistOwnerOnlyError ||
    error instanceof InvalidChecklistError ||
    error instanceof ChecklistFullError
  ) {
    return { status: "error", message: error.message };
  }
  return null;
}

/** Signed in, runs `run`, revalidates; a known error comes back as one. */
async function act(
  run: (userId: string) => Promise<string | void>,
  checklistId?: string,
): Promise<ChecklistActionState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Not signed in." };
  let touched: string | void;
  try {
    touched = await run(user.id);
  } catch (error) {
    const result = known(error);
    if (result) return result;
    throw error;
  }
  revalidateLists(checklistId ?? touched ?? undefined);
  return { status: "success" };
}

// --- Lists ------------------------------------------------------------------

export async function createChecklistAction(
  _prev: ChecklistFormState,
  formData: FormData,
): Promise<ChecklistFormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Not signed in." };
  let id: string;
  try {
    ({ id } = await checklistService.create(
      user.id,
      {
        title: formData.get("title"),
        icon: formData.get("icon") ?? undefined,
        currency: formData.get("currency") ?? undefined,
      },
      String(formData.get("template") ?? "") || undefined,
    ));
  } catch (error) {
    if (error instanceof InvalidChecklistError) {
      return { status: "error", message: error.message, field: error.field };
    }
    throw error;
  }
  revalidateLists();
  redirect(`/lists/${id}`);
}

export async function updateChecklistAction(
  checklistId: string,
  _prev: ChecklistFormState,
  formData: FormData,
): Promise<ChecklistFormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Not signed in." };
  try {
    await checklistService.update(user.id, checklistId, {
      title: formData.get("title"),
      icon: formData.get("icon") ?? undefined,
      currency: formData.get("currency") ?? undefined,
    });
  } catch (error) {
    if (error instanceof InvalidChecklistError) {
      return { status: "error", message: error.message, field: error.field };
    }
    if (
      error instanceof ChecklistNotFoundError ||
      error instanceof ChecklistOwnerOnlyError
    ) {
      return { status: "error", message: error.message };
    }
    throw error;
  }
  revalidateLists(checklistId);
  return { status: "idle" };
}

export async function setChecklistPinnedAction(
  checklistId: string,
  pinned: boolean,
) {
  return act(
    (userId) => checklistService.setPinned(userId, checklistId, pinned),
    checklistId,
  );
}

/** S27-05 — this person's Telegram messages about a shared list. */
export async function setChecklistNotifyAction(
  checklistId: string,
  notify: boolean,
) {
  return act(
    (userId) => checklistService.setNotify(userId, checklistId, notify),
    checklistId,
  );
}

export async function moveChecklistAction(
  checklistId: string,
  direction: "up" | "down",
) {
  return act((userId) => checklistService.move(userId, checklistId, direction));
}

export async function archiveChecklistAction(checklistId: string) {
  return act(
    (userId) => checklistService.archive(userId, checklistId, new Date()),
    checklistId,
  );
}

export async function unarchiveChecklistAction(checklistId: string) {
  return act(
    (userId) => checklistService.unarchive(userId, checklistId),
    checklistId,
  );
}

export async function deleteChecklistAction(checklistId: string) {
  const result = await act((userId) =>
    checklistService.delete(userId, checklistId),
  );
  if (result.status === "error") return result;
  redirect("/lists");
}

// --- Items ------------------------------------------------------------------

export async function addChecklistItemsAction(
  checklistId: string,
  text: string,
  price = "",
  date = "",
): Promise<ChecklistActionState & { links?: string[] }> {
  let links: string[] = [];
  const result = await act(async (userId) => {
    ({ links } = await checklistService.addItems(
      userId,
      checklistId,
      text,
      price,
      date,
    ));
    // S27-06 — links are told once their pages gave them names.
    if (links.length === 0) tellOthers(userId, checklistId);
  }, checklistId);
  return result.status === "success" ? { ...result, links } : result;
}

/** S26-12 — `price` as typed ("49,99"), `url` as typed; "" — none. */
export async function updateChecklistItemAction(
  itemId: string,
  fields: {
    text: string;
    note: string;
    url: string;
    price: string;
    date: string;
  },
) {
  return act(async (userId) => {
    const checklistId = await checklistService.updateItem(userId, itemId, {
      text: fields.text,
      note: fields.note,
      url: fields.url,
      priceCents: fields.price,
      date: fields.date,
    });
    tellOthers(userId, checklistId);
    return checklistId;
  });
}

export async function setChecklistItemCheckedAction(
  itemId: string,
  checked: boolean,
) {
  return act(async (userId) => {
    const checklistId = await checklistService.setItemChecked(
      userId,
      itemId,
      checked,
    );
    if (checked) tellOthers(userId, checklistId);
    return checklistId;
  });
}

export async function deleteChecklistItemAction(itemId: string) {
  return act((userId) => checklistService.deleteItem(userId, itemId));
}

export async function moveChecklistItemAction(itemId: string, toIndex: number) {
  return act((userId) => checklistService.moveItem(userId, itemId, toIndex));
}

export async function uncheckAllAction(checklistId: string) {
  return act(
    (userId) => checklistService.uncheckAll(userId, checklistId),
    checklistId,
  );
}

export async function clearCheckedAction(checklistId: string) {
  return act(
    (userId) => checklistService.clearChecked(userId, checklistId),
    checklistId,
  );
}
