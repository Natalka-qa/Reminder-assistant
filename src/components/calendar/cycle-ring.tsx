import type { CycleDayKind } from "@/features/cycle/cycle-view";
import { cn } from "@/lib/utils";

const RINGS: Record<CycleDayKind, string> = {
  period: "bg-cycle/30 dark:bg-cycle/45",
  expected: "border-[1.5px] border-dashed border-cycle",
  possible: "border border-dashed border-cycle/60",
};

/**
 * sprint-29-tasks.md S29-03 — around a day's number, outside today's ring:
 * filled — marked, dashed — expected, faint — possible. The number comes
 * after it in a `relative` parent, positioned too, so it stays on top.
 */
export function CycleRing({ kind }: { kind: CycleDayKind | undefined }) {
  if (!kind) return null;
  return (
    <span
      aria-hidden
      className={cn("absolute -inset-[3px] rounded-full", RINGS[kind])}
    />
  );
}
