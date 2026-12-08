"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GroupedRow } from "@/components/ui/grouped-rows";
import { SwitchTrack } from "@/components/ui/switch-track";
import { updateDecemberEditionAction } from "./actions";

// DECEMBER_EDITION_SPEC.md §2 — under System / Light / Dark, only while the
// edition's dates are on (the page leaves it out otherwise). The layer
// switches at once, cross-fading like a theme change; the account keeps it.
export function DecemberEditionRow({ saved }: { saved: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(saved);

  async function toggle() {
    const next = !on;
    setOn(next);
    applySeason(next);
    const result = await updateDecemberEditionAction(next);
    if (result.status === "error") {
      setOn(!next);
      applySeason(!next);
      if (result.message) toast.error(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <GroupedRow
      label="December edition"
      hint="1 December to 6 January, on top of your theme"
      value={
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="December edition"
          onClick={toggle}
          className="flex min-h-11 items-center"
        >
          <SwitchTrack checked={on} />
        </button>
      }
    />
  );
}

/** Puts the layer on <html> (or takes it off), cross-faded where possible. */
function applySeason(on: boolean) {
  const apply = () => {
    if (on) document.documentElement.dataset.season = "december";
    else delete document.documentElement.dataset.season;
  };
  const start = (
    document as Document & {
      startViewTransition?: (update: () => void) => unknown;
    }
  ).startViewTransition;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!start || reduced) apply();
  else start.call(document, apply);
}
