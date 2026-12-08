import Image from "next/image";

// DECEMBER_EDITION_SPEC.md §5.4 — the still life after Home's last block,
// on a phone only: full-bleed, its top 40% fading in, sitting on the tab
// bar once scrolled to the end. Part of the content (never fixed, never
// over text). Placeholder crops for now (spec §4).
const FADE_UP = "[mask-image:linear-gradient(180deg,transparent_0%,#000_40%)]";

export function DecemberBottomScene({
  dark = true,
}: {
  /** Off on an empty day: there the dark bokeh photo is the one picture. */
  dark?: boolean;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none -mx-6 mt-2.5 -mb-4 md:hidden"
    >
      <Image
        src="/seasonal/december/light-bottom.webp"
        alt=""
        width={1260}
        height={344}
        unoptimized
        className={`block h-auto w-full dark:hidden ${FADE_UP}`}
      />
      {dark && (
        <Image
          src="/seasonal/december/dark-bottom.webp"
          alt=""
          width={1096}
          height={320}
          unoptimized
          className={`hidden h-auto w-full dark:block ${FADE_UP}`}
        />
      )}
    </div>
  );
}
