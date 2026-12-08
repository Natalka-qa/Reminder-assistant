import Image from "next/image";

// DECEMBER_EDITION_SPEC.md §5.1 — Home's header in the December edition:
// pine and string lights across the top (fading out over its lower 45%),
// in light a sprig at the right edge, and a brass star top-right. All
// decorative. Light and dark art are both in the page and CSS shows one,
// since "System" is only known in the browser. Placeholder crops for now
// (spec §4): replace in public/seasonal/december/, same names.
const FADE_DOWN =
  "[mask-image:linear-gradient(180deg,#000_55%,transparent_100%)]";

export function DecemberHeaderArt() {
  return (
    <>
      <Image
        src="/seasonal/december/light-top.webp"
        alt=""
        aria-hidden
        width={1260}
        height={208}
        unoptimized
        loading="eager"
        className={`pointer-events-none absolute -top-10 -left-6 w-[calc(100%+48px)] max-w-none md:-left-10 md:w-[calc(100%+80px)] dark:hidden ${FADE_DOWN}`}
      />
      <Image
        src="/seasonal/december/dark-top.webp"
        alt=""
        aria-hidden
        width={1260}
        height={208}
        unoptimized
        loading="eager"
        className={`pointer-events-none absolute -top-10 -left-6 hidden w-[calc(100%+48px)] max-w-none md:-left-10 md:w-[calc(100%+80px)] dark:block ${FADE_DOWN}`}
      />
      <Image
        src="/seasonal/december/light-sprig.webp"
        alt=""
        aria-hidden
        width={182}
        height={260}
        unoptimized
        className="pointer-events-none absolute top-[138px] -right-6 w-[62px] max-w-none [mask-image:radial-gradient(70%_50%_at_100%_50%,#000_45%,transparent_100%)] md:-right-10 dark:hidden"
      />
      <BrassStar
        size={18}
        className="pointer-events-none absolute top-[26px] right-1.5"
      />
    </>
  );
}

/** A 4-point brass star: top-right of the header, and the greeting's mark. */
export function BrassStar({
  size,
  className,
}: {
  size: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={className}
    >
      <path
        d="M8 0 Q8.7 7.3 16 8 Q8.7 8.7 8 16 Q7.3 8.7 0 8 Q7.3 7.3 8 0Z"
        className="fill-(--x-brass)"
      />
    </svg>
  );
}

/** The 34×1px burgundy rule under the name (spec §5.1) and headlines. */
export function DecemberRule({
  className = "mt-3 mb-0.5",
}: {
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={`relative h-px w-[34px] bg-(--x-burg) ${className}`}
    />
  );
}
