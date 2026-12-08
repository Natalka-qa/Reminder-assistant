import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";

export const verifySession = cache(async () => {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  return session;
});

export type CurrentUser = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  timezone: string;
  /** Finished or skipped /onboarding; until then the app sends them there. */
  onboarded: boolean;
  /** Settings → Appearance (sprint-23-tasks.md S23-03). */
  theme: "SYSTEM" | "LIGHT" | "DARK";
  /** DECEMBER_EDITION_SPEC.md §2 — the seasonal layer, unless switched off. */
  decemberEdition: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  if (!session?.user) {
    return null;
  }
  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email ?? "",
    image: session.user.image ?? null,
    timezone: session.user.timezone,
    onboarded: session.user.onboarded ?? true,
    theme: session.user.theme ?? "SYSTEM",
    decemberEdition: session.user.decemberEdition ?? true,
  };
});
