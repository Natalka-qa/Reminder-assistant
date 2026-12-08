import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DecemberRule } from "./header-art";

// DECEMBER_EDITION_SPEC.md §5.5 — Home's "nothing planned" in the edition:
// a left-aligned serif headline, the burgundy rule, one line, the primary
// button. In the prototype it's a screen of its own; here it sits on Home
// under the header art and the note, so in light it's the copy alone (the
// pine and the still life are already on the page). In dark the bokeh photo
// (pine and soft lights) comes first, its warm light breathing (opacity,
// 7s — .x-empty-halo; still with reduced motion), and the copy overlaps
// its fade by 40px. Unlike the prototype's own screen the photo sits
// mid-page here, so its top fades in too.
export function DecemberEmptyState({
  title,
  ctaHref,
}: {
  title: string;
  ctaHref: string;
}) {
  return (
    // pb: TaskExamples tucks 72px up under the usual empty state; this
    // keeps ~46px between them here.
    <div className="relative flex flex-col pb-[88px]">
      <div
        aria-hidden
        className="pointer-events-none relative -mx-6 hidden h-[330px] overflow-hidden md:-mx-10 dark:block"
      >
        <Image
          src="/seasonal/december/dark-bokeh.webp"
          alt=""
          fill
          unoptimized
          className="[mask-image:linear-gradient(180deg,transparent_0%,#000_18%,#000_45%,transparent_100%)] object-cover object-[30%_40%] opacity-85"
        />
        <div className="x-empty-halo absolute inset-0" />
      </div>
      <div className="relative flex flex-col gap-2.5 dark:-mt-10">
        <p className="font-display max-w-[300px] text-[46px] leading-[1.04] font-light tracking-[-0.01em] text-pretty">
          {title}
        </p>
        <DecemberRule className="mt-1.5 mb-1" />
        <p className="text-text-secondary max-w-[290px] text-[15px] leading-[1.6] text-pretty">
          Leave the list for tomorrow. Or add something small.
        </p>
        <Button
          nativeButton={false}
          render={<Link href={ctaHref} />}
          className="mt-[18px] self-start"
        >
          Add a task
        </Button>
      </div>
    </div>
  );
}
