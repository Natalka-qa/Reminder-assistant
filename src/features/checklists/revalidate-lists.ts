import "server-only";
import { revalidatePath } from "next/cache";

/** After a change to lists: every page that shows them. */
export function revalidateLists(checklistId?: string) {
  revalidatePath("/lists");
  revalidatePath("/dashboard");
  if (checklistId) revalidatePath(`/lists/${checklistId}`);
  // S25-05 — a task's page shows its list too.
  revalidatePath("/tasks/[id]", "page");
}
