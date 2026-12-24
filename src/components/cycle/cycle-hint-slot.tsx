import { cycleHintService } from "@/features/cycle/cycle-hint.service";
import { CycleHintCard } from "@/components/cycle/cycle-hint-card";

// sprint-29-tasks.md S29-05 — nothing at all while the cycle is off.
export async function CycleHintSlot({
  userId,
  timezone,
  className,
}: {
  userId: string;
  timezone: string;
  className?: string;
}) {
  const hint = await cycleHintService.getHint(userId, timezone);
  return hint && <CycleHintCard hint={hint} className={className} />;
}
