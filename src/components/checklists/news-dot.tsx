import { cn } from "@/lib/utils";

/** S27-04 — others changed this since the person's last visit. */
export function NewsDot({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "bg-burgundy inline-block size-2 shrink-0 rounded-full align-middle",
        className,
      )}
    >
      <span className="sr-only"> New</span>
    </span>
  );
}
