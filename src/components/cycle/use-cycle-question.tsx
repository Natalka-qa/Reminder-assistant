"use client";

import { startTransition, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  shortDay,
  warningText,
  type CycleChoice,
  type CycleWarning,
  type LocalMoment,
} from "@/features/cycle/cycle-planning";

// sprint-29-tasks.md S29-04 — a form's save comes back as "cycle" when it
// lands on likely period days: the question, and the same save sent again
// with the answer.
export function useCycleQuestion<
  State extends { status: string; cycle?: CycleWarning },
>({
  state,
  dispatch,
  keepLabel,
  onMove,
}: {
  state: State;
  dispatch: (formData: FormData) => void;
  /** "Create anyway". */
  keepLabel: string;
  /** Shows the new day in the form while it's being saved. */
  onMove?: (to: LocalMoment) => void;
}) {
  const sent = useRef<FormData | null>(null);
  const [answered, setAnswered] = useState<State | null>(null);
  const warning =
    state.status === "cycle" && state !== answered ? state.cycle : undefined;

  function submit(formData: FormData) {
    sent.current = formData;
    startTransition(() => dispatch(formData));
  }

  function answer(choice: CycleChoice, to?: LocalMoment) {
    setAnswered(state);
    if (!sent.current) return;
    const formData = new FormData();
    for (const [key, value] of sent.current) formData.append(key, value);
    formData.set("cycleChoice", choice);
    if (to) {
      formData.set("date", to.date);
      formData.set("time", to.time ?? "");
      // Back to Calendar on the day it went to.
      if (formData.has("returnTo")) {
        formData.set("returnTo", `/calendar?date=${to.date}`);
      }
      onMove?.(to);
    }
    startTransition(() => dispatch(formData));
  }

  const dialog = warning && (
    <CycleQuestion
      warning={warning}
      keepLabel={keepLabel}
      onKeep={() => answer("keep")}
      onMove={(to) => answer("moved", to)}
      onMoveDays={() => answer("move-days")}
      onBack={() => setAnswered(state)}
    />
  );
  return { submit, dialog };
}

function CycleQuestion({
  warning,
  keepLabel,
  onKeep,
  onMove,
  onMoveDays,
  onBack,
}: {
  warning: CycleWarning;
  keepLabel: string;
  onKeep: () => void;
  onMove: (to: LocalMoment) => void;
  onMoveDays: () => void;
  onBack: () => void;
}) {
  const { title, lines } = warningText(warning);
  const { move, movableDays, dates } = warning;
  return (
    <AlertDialog open onOpenChange={(open) => !open && onBack()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div />}>
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {/* Three answers: one under another, on any screen. */}
        <AlertDialogFooter className="flex-col sm:flex-col">
          {move && (
            <Button className="h-11" onClick={() => onMove(move)}>
              Move to {shortDay(move.date)}
              {move.time ? `, ${move.time}` : ""}
            </Button>
          )}
          {movableDays > 0 && (
            <Button className="h-11" onClick={onMoveDays}>
              {movableDays < dates.length
                ? `Move ${movableDays} of these days`
                : dates.length === 1
                  ? "Move that day"
                  : "Move those days"}
            </Button>
          )}
          <Button variant="secondary" className="h-11" onClick={onKeep}>
            {keepLabel}
          </Button>
          <Button variant="ghost" className="h-11" onClick={onBack}>
            Pick another day
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
