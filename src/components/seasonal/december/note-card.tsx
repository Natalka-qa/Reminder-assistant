import Link from "next/link";
import { BrassStar } from "./header-art";

// DECEMBER_EDITION_SPEC.md §5.2 — the assistant card as "a note": same
// layout, padding, type and behaviour as AssistantInsight, on stationery —
// --x-card, a hairline frame inset 6px (the double rule), paper grain, a
// brass label and a signature. Light: an engraved pine sprig cropped at the
// bottom-right. Dark: no objects, only amber light from past the right
// edge, a blurred branch shadow at the top-right and a little depth (the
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
      <EngravedSprig />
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

/** Light only: the engraved sprig with two berries, bottom-right. */
function EngravedSprig() {
  return (
    <svg
      aria-hidden
      width="150"
      height="120"
      viewBox="0 0 150 120"
      fill="none"
      className="pointer-events-none absolute -right-[18px] -bottom-6 opacity-90 dark:hidden"
    >
      <g className="stroke-(--x-ink-soft)" strokeLinecap="round">
        <path d="M170 130 C130 110 100 88 64 82" strokeWidth={0.9} />
        <path
          d="M162.9 126.4 Q155.5 126.5 149.9 130.0 M162.9 126.4 Q158.8 120.2 158.4 113.6 M157.7 123.7 Q150.5 123.7 145.0 127.1 M157.7 123.7 Q153.7 117.6 153.4 111.2 M152.6 120.9 Q145.6 121.0 140.2 124.2 M152.6 120.9 Q148.8 115.0 148.5 108.8 M147.6 118.2 Q140.7 118.2 135.5 121.3 M147.6 118.2 Q143.9 112.4 143.7 106.3 M142.7 115.5 Q136.0 115.5 130.9 118.5 M142.7 115.5 Q139.1 109.9 138.9 104.0 M137.9 112.8 Q131.4 112.8 126.4 115.7 M137.9 112.8 Q134.4 107.3 134.2 101.6 M133.1 110.2 Q126.8 110.2 122.0 113.0 M133.1 110.2 Q129.7 104.9 129.5 99.3 M128.4 107.6 Q122.3 107.6 117.6 110.4 M128.4 107.6 Q125.1 102.5 124.9 97.1 M123.7 105.1 Q117.8 105.1 113.3 107.8 M123.7 105.1 Q120.5 100.1 120.2 94.9 M119.1 102.6 Q113.3 102.7 109.0 105.4 M119.1 102.6 Q115.9 97.8 115.6 92.8 M114.5 100.2 Q108.9 100.4 104.8 103.0 M114.5 100.2 Q111.4 95.7 111.0 90.8 M109.9 97.9 Q104.6 98.2 100.6 100.7 M109.9 97.9 Q106.8 93.6 106.4 88.8 M105.3 95.7 Q100.2 96.0 96.4 98.6 M105.3 95.7 Q102.3 91.6 101.8 87.0 M100.8 93.6 Q95.8 94.0 92.2 96.6 M100.8 93.6 Q97.8 89.7 97.2 85.3 M96.2 91.7 Q91.5 92.2 88.1 94.7 M96.2 91.7 Q93.2 87.9 92.6 83.7 M91.7 89.8 Q87.1 90.4 83.9 92.9 M91.7 89.8 Q88.7 86.3 88.0 82.3 M87.1 88.1 Q82.7 88.8 79.7 91.3 M87.1 88.1 Q84.1 84.8 83.4 81.0 M82.4 86.5 Q78.3 87.3 75.5 89.8 M82.4 86.5 Q79.5 83.5 78.7 79.9 M77.8 85.1 Q73.9 86.0 71.3 88.5 M77.8 85.1 Q74.9 82.3 74.0 78.9 M73.1 83.9 Q69.4 84.9 67.0 87.3 M73.1 83.9 Q70.2 81.3 69.2 78.1 M68.3 82.8 Q64.8 83.9 62.7 86.3 M68.3 82.8 Q65.5 80.5 64.4 77.4"
          strokeWidth={0.7}
        />
      </g>
      <g className="fill-(--x-berry) stroke-(--x-berry-line)" strokeWidth={0.6}>
        <circle cx="70" cy="80" r="2.6" />
        <circle cx="64" cy="86" r="2.2" />
      </g>
      <g className="fill-(--x-paper)" opacity={0.7}>
        <circle cx="69.09" cy="79.09" r="0.73" />
        <circle cx="63.23" cy="85.23" r="0.62" />
      </g>
    </svg>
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
