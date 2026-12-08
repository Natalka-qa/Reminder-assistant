import Image from "next/image";

// DECEMBER_EDITION_SPEC.md §5.1 — Home's header in the December edition.
// Light: a flat-lay corner (pine, baubles, a gift) top-right, its soft fade
// baked into the image's alpha. Dark: string lights across the top with
// their glow, faded to black in the image and laid on with `screen`, so the
// black drops out and only the light shows. Plus a brass star top-right in
// dark. All decorative. Light and dark art are both in the page and CSS
// shows one, since "System" is only known in the browser.
export function DecemberHeaderArt() {
  return (
    <>
      <Image
        src="/seasonal/december/light-top.webp"
        alt=""
        aria-hidden
        width={820}
        height={780}
        unoptimized
        loading="eager"
        className="pointer-events-none absolute -top-10 -right-8 w-[210px] max-w-none max-[360px]:w-[180px] md:-right-10 md:w-[340px] dark:hidden"
      />
      <Image
        src="/seasonal/december/dark-top.webp"
        alt=""
        aria-hidden
        width={1400}
        height={508}
        unoptimized
        loading="eager"
        className="pointer-events-none absolute -top-10 -left-6 hidden w-[calc(100%+48px)] max-w-none mix-blend-screen md:-left-10 md:w-[calc(100%+80px)] dark:block"
      />
      <BrassStar
        size={18}
        className="pointer-events-none absolute top-[26px] right-1.5 hidden dark:block"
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
