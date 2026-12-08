"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

// 2026-12-08 — an odometer for a count that changes in place (Home's
// "3 things today" after a task is done): the old number rolls out and the
// new one in — up when it grows, down when it shrinks (--dur-3, ease-out;
// a calm take on designbookmark's "Odometer", no spring). Nothing moves on
// the first render. Both numbers share one grid cell; clip-path, not
// overflow, keeps the text on the line's baseline.
export function RollingNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const [roll, setRoll] = useState<{
    value: number;
    previous: number | null;
    key: number;
  }>({ value, previous: null, key: 0 });
  if (roll.value !== value) {
    setRoll({ value, previous: roll.value, key: roll.key + 1 });
  }
  const direction =
    roll.previous === null ? null : value > roll.previous ? "up" : "down";

  return (
    <span
      className={cn(
        "inline-grid tabular-nums [clip-path:inset(0)] *:[grid-area:1/1]",
        className,
      )}
    >
      {roll.previous !== null && (
        <span
          key={`out-${roll.key}`}
          aria-hidden
          className={cn(
            "motion-reduce:hidden",
            direction === "up" ? "roll-out-up" : "roll-out-down",
          )}
          onAnimationEnd={() =>
            setRoll((current) =>
              current.key === roll.key
                ? { ...current, previous: null }
                : current,
            )
          }
        >
          {roll.previous}
        </span>
      )}
      <span
        key={`in-${roll.key}`}
        className={cn(
          direction === "up" && "roll-in-up",
          direction === "down" && "roll-in-down",
        )}
      >
        {value}
      </span>
    </span>
  );
}
