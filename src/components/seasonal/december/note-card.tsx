import Link from "next/link";
import { BrassStar } from "./header-art";

// DECEMBER_EDITION_SPEC.md §5.2 — the assistant card as "a note": same
// layout, padding, type and behaviour as AssistantInsight, on stationery —
// --x-card, a hairline frame inset 6px (the double rule), paper grain, a
// brass label and a signature. Light: just the paper (the spec's engraved
// sprig was dropped). Dark: amber light from past the right edge, a
// blurred branch shadow at the top-right and a little depth (the
// gradients are .x-note-* in globals.css). Text stays ≥ 4.5:1 throughout.
export function DecemberNoteCard({
  title,
  body,
  moreHref,
}: {
  title: string;
  body: string;
  moreHref?: string;
}) {
  return (
    <div className="relative flex flex-col gap-[9px] overflow-hidden rounded-[20px] border border-(--x-line) bg-(--x-card) bg-(image:--x-card) px-6 pt-6 pb-[22px]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-(image:--x-grain)"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-1.5 rounded-[15px] border border-(--x-line-faint)"
      />
      <div
        aria-hidden
        className="x-note-amber pointer-events-none absolute inset-0 hidden dark:block"
      />
      <div
        aria-hidden
        className="x-note-depth pointer-events-none absolute inset-0 hidden dark:block"
      />
      <BranchShadow />

      <div className="relative flex items-center gap-2">
        <BrassStar size={11} />
        <span className="text-[13px] font-medium whitespace-nowrap text-(--x-brass-text)">
          A note from your assistant
        </span>
      </div>
      <p className="font-display text-text-primary relative max-w-[230px] text-[30px] leading-[1.1] font-light">
        {title}
      </p>
      <p className="text-text-secondary relative max-w-[270px] text-[14px] leading-[1.6] text-pretty">
        {body}
      </p>
      {moreHref && (
        <Link
          href={moreHref}
          className="relative self-start text-[14px] font-semibold text-(--x-brass-text) underline decoration-(--x-brass)/50 underline-offset-4 hover:decoration-(--x-brass-text)"
        >
          How it&apos;s going →
        </Link>
      )}
      <p className="font-display relative mt-1.5 text-[17px] text-(--x-brass-text) italic">
        with care, your assistant
      </p>
    </div>
  );
}

/** Dark only: a pine branch's soft shadow falling on the note, top-right. */
function BranchShadow() {
  return (
    <svg
      aria-hidden
      width="250"
      height="120"
      viewBox="0 0 250 120"
      fill="none"
      className="pointer-events-none absolute -top-3.5 -right-5 hidden opacity-[0.22] blur-[1.6px] dark:block"
    >
      <g className="stroke-(--x-branch-shadow)" strokeLinecap="round">
        <path d="M250 -10 C200 20 150 30 96 58" strokeWidth={3} />
        <path
          d="M244.0 -6.5 L240.0 18.7 M244.0 -6.5 L220.4 -16.1 M239.5 -4.0 L235.2 20.7 M239.5 -4.0 L216.4 -13.8 M235.0 -1.6 L230.4 22.7 M235.0 -1.6 L212.4 -11.6 M230.5 0.8 L225.6 24.6 M230.5 0.8 L208.4 -9.4 M226.0 3.0 L220.8 26.4 M226.0 3.0 L204.4 -7.3 M221.5 5.2 L216.1 28.1 M221.5 5.2 L200.4 -5.2 M217.0 7.3 L211.4 29.8 M217.0 7.3 L196.3 -3.2 M212.4 9.3 L206.7 31.4 M212.4 9.3 L192.3 -1.2 M207.9 11.3 L202.1 32.9 M207.9 11.3 L188.2 0.7 M203.4 13.3 L197.5 34.4 M203.4 13.3 L184.1 2.7 M198.8 15.2 L192.9 35.9 M198.8 15.2 L180.0 4.6 M194.3 17.0 L188.3 37.3 M194.3 17.0 L175.9 6.5 M189.7 18.8 L183.7 38.7 M189.7 18.8 L171.7 8.4 M185.2 20.6 L179.2 40.1 M185.2 20.6 L167.6 10.3 M180.6 22.4 L174.6 41.5 M180.6 22.4 L163.4 12.2 M176.0 24.2 L170.1 42.9 M176.0 24.2 L159.1 14.2 M171.4 25.9 L165.6 44.3 M171.4 25.9 L154.9 16.1 M166.8 27.7 L161.1 45.6 M166.8 27.7 L150.6 18.0 M162.2 29.4 L156.7 47.0 M162.2 29.4 L146.3 20.0 M157.6 31.2 L152.2 48.4 M157.6 31.2 L142.0 22.0 M153.0 33.0 L147.7 49.9 M153.0 33.0 L137.7 24.0 M148.3 34.8 L143.2 51.3 M148.3 34.8 L133.3 26.1 M143.6 36.6 L138.8 52.8 M143.6 36.6 L129.0 28.2 M138.9 38.5 L134.3 54.3 M138.9 38.5 L124.6 30.4 M134.2 40.4 L129.8 55.9 M134.2 40.4 L120.2 32.6 M129.5 42.4 L125.3 57.5 M129.5 42.4 L115.7 34.9 M124.8 44.4 L120.8 59.2 M124.8 44.4 L111.3 37.2 M120.0 46.5 L116.3 61.0 M120.0 46.5 L106.8 39.6 M115.3 48.6 L111.8 62.8 M115.3 48.6 L102.3 42.0 M110.5 50.8 L107.3 64.6 M110.5 50.8 L97.8 44.6 M105.7 53.1 L102.7 66.6 M105.7 53.1 L93.2 47.2 M100.8 55.5 L98.1 68.6 M100.8 55.5 L88.7 49.9"
          strokeWidth={2.2}
        />
      </g>
    </svg>
  );
}
