"use client";

import { useTransition, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  dismissCycleHintAction,
  keepTaskOnPeriodAction,
  markPeriodEndAction,
  markPeriodStartAction,
  moveTaskOffPeriodAction,
  type CycleResult,
} from "@/features/cycle/actions";
import type { CycleHint } from "@/features/cycle/cycle-hints";
import {
  dayList,
  shortDay,
  warningText,
} from "@/features/cycle/cycle-planning";
import { cn } from "@/lib/utils";

// sprint-29-tasks.md S29-05 — one question or remark, answered in a tap.
export function CycleHintCard({
  hint,
  className,
}: {
  hint: CycleHint;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();

  function act(
    work: () => Promise<CycleResult<{ message?: string }>>,
    done?: string,
  ) {
    startTransition(async () => {
      const result = await work();
      if (result.status === "error") toast.error(result.message);
      else if (result.message ?? done) toast.success(result.message ?? done);
    });
  }

  const answer = (label: string, onClick: () => void, quiet = false) => (
    <Button
      key={label}
      type="button"
      variant={quiet ? "ghost" : "secondary"}
      disabled={pending}
      onClick={onClick}
      className="h-11 px-4 text-[14px]"
    >
      {label}
    </Button>
  );
  const dismiss = (label: string) =>
    answer(label, () => act(() => dismissCycleHintAction(hint.kind)), true);

  let title: ReactNode;
  let lines: string[] = [];
  let answers: ReactNode;
  switch (hint.kind) {
    case "start":
      title = hint.title;
      lines = hint.detail ? [hint.detail] : [];
      answers = (
        <>
          {hint.days.map(({ label, date }) =>
            answer(label, () =>
              act(() => markPeriodStartAction(date), "Start marked"),
            ),
          )}
          {dismiss("Not yet")}
        </>
      );
      break;
    case "end":
      title = hint.title;
      answers = (
        <>
          {hint.days.map(({ label, date }) =>
            answer(label, () =>
              act(() => markPeriodEndAction(hint.periodId, date), "End marked"),
            ),
          )}
          {dismiss("Still going")}
        </>
      );
      break;
    case "unusual":
      title = hint.title;
      lines = [hint.detail];
      answers = dismiss("Got it");
      break;
    case "move": {
      const { taskId, taskTitle, warning } = hint;
      const { move, movableDays, dates, series } = warning;
      const text = warningText(warning);
      title = (
        <Link href={`/tasks/${taskId}`} className="hover:underline">
          {taskTitle}
          {!series && ` · ${dayList(dates)}`}
        </Link>
      );
      lines = [`${text.title}.`, ...text.lines];
      const moveIt = () => act(() => moveTaskOffPeriodAction(taskId));
      answers = (
        <>
          {move &&
            answer(
              `Move to ${shortDay(move.date)}${move.time ? `, ${move.time}` : ""}`,
              moveIt,
            )}
          {movableDays > 0 &&
            answer(
              dates.length === 1 ? "Move that day" : "Move those days",
              moveIt,
            )}
          {!move && !series && (
            <Link
              href={`/tasks/${taskId}/edit`}
              className="text-accent-text flex min-h-11 items-center px-2 text-[14px] font-semibold"
            >
              Change the day
            </Link>
          )}
          {answer(
            "Keep it",
            () => act(() => keepTaskOnPeriodAction(taskId)),
            true,
          )}
        </>
      );
    }
  }

  return (
    <section
      aria-label="Cycle"
      aria-busy={pending}
      className={cn(
        "bg-rose-tint border-rose-tint-border flex flex-col gap-2 rounded-[14px] border px-4 py-3",
        className,
      )}
    >
      <div className="flex flex-col gap-0.5">
        <p className="text-text-primary text-[15px] font-semibold [overflow-wrap:anywhere]">
          {title}
        </p>
        {lines.map((line) => (
          <p key={line} className="text-text-secondary text-[13px]/[1.5]">
            {line}
          </p>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">{answers}</div>
    </section>
  );
}
