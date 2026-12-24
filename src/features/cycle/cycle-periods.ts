import "server-only";
import { endKey } from "./cycle-hints";
import type { PeriodMark } from "./cycle-marks";
import { cycleRepository } from "./cycle.repository";

/**
 * The marked periods, the newest first, for anything that looks ahead: the
 * open one counts as going on when "Still going" was answered today. With
 * the hints put away.
 */
export async function loadPeriods(userId: string, today: string) {
  const [periods, dismissed] = await Promise.all([
    cycleRepository.findPeriods(userId),
    cycleRepository.findDismissed(userId, today),
  ]);
  return {
    dismissed,
    periods: periods.map((period): PeriodMark =>
      period.endedOn === null && dismissed.has(endKey(period))
        ? { ...period, goingOn: today }
        : period,
    ),
  };
}
