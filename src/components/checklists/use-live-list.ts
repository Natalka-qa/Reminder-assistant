"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// sprint-27-tasks.md S27-04 — a shared list that's open keeps up with the
// others: it asks for the list's version (a small request) and re-reads the
// page only when that changed. It stops when nobody touches the page for a
// while, so a forgotten tab doesn't keep the database awake.

/** How often it asks while the page is in use. */
const POLL_MS = 20_000;
/** Untouched for this long — no more asking until the next touch. */
const IDLE_MS = 3 * 60_000;
/** Away for this long — coming back is a new visit. */
const AWAY_MS = 60_000;

export type LiveList = {
  /** The list's changedAt, ISO. */
  version: string;
  /** Up to when the person had seen it, ISO. */
  seenAt: string | null;
};

/**
 * Returns the time after which others' changes are new. It stays put during
 * a visit, so a dot doesn't vanish while being looked at. `newest` — the
 * last change by someone else on the screen. `live` null — not shared.
 */
export function useLiveList(
  checklistId: string,
  live: LiveList | null,
  newest: string | null,
): string | null {
  const router = useRouter();
  const shared = live !== null;
  const version = live?.version ?? null;
  const [since, setSince] = useState(live?.seenAt ?? null);
  // Someone joined while the page was open.
  if (since === null && live?.seenAt) setSince(live.seenAt);

  const shown = useRef(version);
  useEffect(() => {
    shown.current = version;
  }, [version]);

  useEffect(() => {
    if (!shared) return;
    const url = `/api/lists/${checklistId}/changes`;
    let touchedAt = Date.now();
    let hiddenAt: number | null = null;
    let asking = false;
    let stopped = false;

    async function ask() {
      if (asking || stopped || document.hidden) return;
      asking = true;
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (stopped) return;
        if (response.ok) {
          const latest = (await response.json()) as { version: string };
          if (!stopped && latest.version !== shown.current) router.refresh();
        } else if (response.status === 404 || response.status === 401) {
          // Removed, or signed out: the page says so, and there's no more
          // to ask.
          stopped = true;
          router.refresh();
        }
      } catch {
        // Offline — the next one.
      } finally {
        asking = false;
      }
    }

    function touch() {
      const wasIdle = Date.now() - touchedAt > IDLE_MS;
      touchedAt = Date.now();
      if (wasIdle) void ask();
    }

    function visibility() {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== null && Date.now() - hiddenAt > AWAY_MS) {
        // All that was on the screen has been seen.
        setSince(shown.current);
      }
      hiddenAt = null;
      touchedAt = Date.now();
      void ask();
    }

    const timer = setInterval(() => {
      if (Date.now() - touchedAt <= IDLE_MS) void ask();
    }, POLL_MS);
    const touches = ["pointerdown", "keydown", "scroll"] as const;
    for (const name of touches) {
      window.addEventListener(name, touch, { passive: true });
    }
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stopped = true;
      clearInterval(timer);
      for (const name of touches) window.removeEventListener(name, touch);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [checklistId, shared, router]);

  // Only others' changes need marking: one's own are never new.
  const marked = useRef(live?.seenAt ?? null);
  useEffect(() => {
    if (!version || !newest) return;
    if (marked.current !== null && newest <= marked.current) return;
    marked.current = version;
    fetch(`/api/lists/${checklistId}/changes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seen: version }),
      keepalive: true,
    }).catch(() => {
      // Marked on the next visit instead.
    });
  }, [checklistId, version, newest]);

  return since;
}
