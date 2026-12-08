"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";

// DECEMBER_EDITION_SPEC.md §1 — for client components: whether the
// December edition is on (<html data-season="december">, set by the root
// layout before the first paint) and which theme it sits on.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-season"],
  });
  return () => observer.disconnect();
}

export function useSeason(): { active: boolean; theme: "light" | "dark" } {
  const active = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.season === "december",
    () => false,
  );
  const { resolvedTheme } = useTheme();
  return { active, theme: resolvedTheme === "dark" ? "dark" : "light" };
}
