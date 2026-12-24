"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { importantDateService } from "./important-date.service";
import {
  ImportantDateNotFoundError,
  InvalidImportantDateError,
} from "./important-date.errors";

// sprint-28-tasks.md S28-02 — the form on /calendar/dates/….

export type ImportantDateFormState = {
  status: "idle" | "error";
  message?: string;
  field?: string;
};

const NOT_SIGNED_IN = { status: "error", message: "Not signed in." } as const;

function formInput(formData: FormData) {
  return {
    title: formData.get("title"),
    kind: formData.get("kind"),
    day: formData.get("day"),
    month: formData.get("month"),
    year: formData.get("year"),
    remindDaysBefore: formData.get("remindDaysBefore"),
  };
}

function knownError(error: unknown): ImportantDateFormState {
  if (error instanceof InvalidImportantDateError) {
    return { status: "error", message: error.message, field: error.field };
  }
  if (error instanceof ImportantDateNotFoundError) {
    return { status: "error", message: error.message };
  }
  throw error;
}

function backToList(): never {
  revalidatePath("/calendar", "layout");
  revalidatePath("/dashboard");
  redirect("/calendar/dates");
}

export async function createImportantDateAction(
  _prev: ImportantDateFormState,
  formData: FormData,
): Promise<ImportantDateFormState> {
  const user = await getCurrentUser();
  if (!user) return NOT_SIGNED_IN;
  try {
    await importantDateService.create(
      user.id,
      user.timezone,
      formInput(formData),
    );
  } catch (error) {
    return knownError(error);
  }
  backToList();
}

export async function updateImportantDateAction(
  id: string,
  _prev: ImportantDateFormState,
  formData: FormData,
): Promise<ImportantDateFormState> {
  const user = await getCurrentUser();
  if (!user) return NOT_SIGNED_IN;
  try {
    await importantDateService.update(
      user.id,
      user.timezone,
      id,
      formInput(formData),
    );
  } catch (error) {
    return knownError(error);
  }
  backToList();
}

export async function deleteImportantDateAction(
  id: string,
): Promise<ImportantDateFormState> {
  const user = await getCurrentUser();
  if (!user) return NOT_SIGNED_IN;
  try {
    await importantDateService.delete(user.id, id);
  } catch (error) {
    return knownError(error);
  }
  backToList();
}
