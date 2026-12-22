import { urlLabel } from "./money";

// sprint-27-tasks.md S27-06 — an item from a link alone gets a name from
// the link itself: "…/bugatti-bolide-agile-blue-42162" → "Bugatti bolide
// agile blue 42162". Pure, shared by the app and the bot.

const NAME_MAX = 120;

/** A path segment as words; null — an id, a locale, a parameter. */
function segmentName(segment: string): string | null {
  let text: string;
  try {
    text = decodeURIComponent(segment);
  } catch {
    return null;
  }
  // "ref=sr_1_1", "es-es".
  if (/[=&]/u.test(text) || /^[a-z]{2}[-_][a-z]{2}$/iu.test(text)) return null;
  const words = text
    .replace(/\.(?:html?|php|aspx?)$/iu, "")
    .split(/[-_+\s]+/u)
    // The shop's own number: "00263850", "p01234567".
    .filter((word) => word && !/^[a-z]{0,2}\d{7,}$/iu.test(word));
  // "bugatti-bolide", "airpods-4" — not "dp", "product", "B0ABC12345".
  if (words.length < 2 || !words.some((word) => /\p{L}{3,}/u.test(word))) {
    return null;
  }
  const name = words.join(" ").slice(0, NAME_MAX).trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** The product's name in a link's path (the last that reads as one). */
export function slugName(url: string): string | null {
  if (!URL.canParse(url)) return null;
  const names = new URL(url).pathname
    .split("/")
    .map(segmentName)
    .filter((name) => name !== null);
  return names.at(-1) ?? null;
}

/** What an item from a link alone is called: its name, or "amazon.es". */
export function nameFromUrl(url: string): string {
  return slugName(url) ?? urlLabel(url);
}
