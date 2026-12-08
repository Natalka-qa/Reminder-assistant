"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/dal";
import { userService } from "@/features/user/user.service";

// DECEMBER_EDITION_SPEC.md §2 — Settings → Appearance → December edition.
// Only the seasonal layer; the theme choice is never touched.
export async function updateDecemberEditionAction(
  on: boolean,
): Promise<{ status: "success" | "error"; message?: string }> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Not signed in." };
  if (typeof on !== "boolean") {
    return { status: "error", message: "Turn it on or off." };
  }
  await userService.setDecemberEdition(user.id, on);
  // <html data-season> comes from the root layout.
  revalidatePath("/", "layout");
  return { status: "success" };
}
