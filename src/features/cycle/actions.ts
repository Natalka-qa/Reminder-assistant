"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/dal";
import type { CycleSettingsInput } from "@/lib/validation/cycle";
import { CycleError } from "./cycle.errors";
import type { MarkedPeriod } from "./cycle-forecast";
import type { CycleHint } from "./cycle-hints";
import type { Signal, SignalLevel } from "./cycle-marks";
import { cycleHintService } from "./cycle-hint.service";
import { cycleService } from "./cycle.service";

// sprint-29-tasks.md S29-02 — the calendar's cycle panel and Settings →
// Cycle. The service checks everything that comes in.

export type CycleResult<T = object> =
  ({ status: "ok" } & T) | { status: "error"; message: string };

async function run<T extends object>(
  work: (user: CurrentUser) => Promise<T | void>,
): Promise<CycleResult<Partial<T>>> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Not signed in." };
  try {
    const result = await work(user);
    revalidatePath("/calendar");
    revalidatePath("/dashboard");
    revalidatePath("/settings", "layout");
    return { status: "ok", ...(result ?? {}) } as CycleResult<Partial<T>>;
  } catch (error) {
    if (error instanceof CycleError) {
      return { status: "error", message: error.message };
    }
    throw error;
  }
}

export async function markPeriodStartAction(date: string) {
  return run((user) => cycleService.markStart(user.id, user.timezone, date));
}

export async function markPeriodEndAction(id: string, date: string) {
  return run((user) => cycleService.markEnd(user.id, user.timezone, id, date));
}

export async function savePeriodAction(
  id: string | null,
  period: MarkedPeriod,
) {
  return run((user) =>
    cycleService.savePeriod(user.id, user.timezone, id, period),
  );
}

export async function deletePeriodAction(id: string) {
  return run((user) => cycleService.deletePeriod(user.id, id));
}

export async function setDaySignalAction(
  date: string,
  signal: Signal,
  level: SignalLevel | null,
) {
  return run((user) =>
    cycleService.setSignal(user.id, user.timezone, { date, signal, level }),
  );
}

export async function saveCycleSettingsAction(settings: CycleSettingsInput) {
  return run((user) => cycleService.saveSettings(user.id, settings));
}

export async function deleteCycleDataAction() {
  return run((user) => cycleService.deleteEverything(user.id));
}

// S29-05 — the answers to a hint.

export async function dismissCycleHintAction(kind: CycleHint["kind"]) {
  return run((user) => cycleHintService.dismiss(user.id, user.timezone, kind));
}

export async function moveTaskOffPeriodAction(taskId: string) {
  return run((user) => {
    revalidatePath("/tasks", "layout");
    return cycleHintService.moveTask(user.id, user.timezone, taskId);
  });
}

export async function keepTaskOnPeriodAction(taskId: string) {
  return run((user) => cycleHintService.keepTask(user.id, taskId));
}
