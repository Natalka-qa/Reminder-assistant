import { CHECKLIST_ITEM_TEXT_MAX } from "@/lib/validation/checklist";
import { slugName } from "./link-name";
import { PRICE_MAX_CENTS, parsePrice, urlLabel } from "./money";

// sprint-27-tasks.md S27-06 — a product's name and price out of a shop's
// page: its schema.org Product, else its Open Graph tags, else its title.
// Pure; the page is someone else's, so nothing in it is trusted to be there
// or to be of the right type.

export type LinkPage = {
  name: string | null;
  /** With its currency (ISO code); null — not given, or not a price. */
  price: { cents: number; currency: string } | null;
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decode(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/giu,
    (all, decimal, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all;
      const code = decimal ? Number(decimal) : Number.parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    },
  );
}

function clean(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const value = decode(text)
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim()
    .slice(0, CHECKLIST_ITEM_TEXT_MAX)
    .trim();
  return value || null;
}

function metaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]{1,3000}>/giu)) {
    const attribute = (name: string) => {
      const match = new RegExp(
        `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
        "iu",
      ).exec(tag);
      return match ? (match[1] ?? match[2]) : null;
    };
    const key = (attribute("property") ?? attribute("name"))?.toLowerCase();
    const content = attribute("content");
    if (key && content && !tags.has(key)) tags.set(key, content);
  }
  return tags;
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

const PRODUCT_TYPES = ["Product", "ProductGroup", "Book"];

/** A bookshop puts the price on the book's edition — if it has just one. */
function offersOf(product: Json): unknown[] {
  if (product.offers !== undefined) return list(product.offers);
  const editions = list(product.workExample).filter(isObject);
  return editions.length === 1 ? list(editions[0].offers) : [];
}

/** The page's own product: at the top, in a list, or in "@graph". */
function findProduct(html: string): Json | null {
  const scripts = html.matchAll(
    /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/giu,
  );
  for (const [, body] of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      continue;
    }
    for (const top of list(data)) {
      if (!isObject(top)) continue;
      for (const node of [top, ...list(top["@graph"])]) {
        if (
          isObject(node) &&
          list(node["@type"]).some(
            (type) => typeof type === "string" && PRODUCT_TYPES.includes(type),
          )
        ) {
          return node;
        }
      }
    }
  }
  return null;
}

function toPrice(amount: unknown, currency: unknown): LinkPage["price"] {
  if (typeof currency !== "string") return null;
  const cents =
    typeof amount === "number"
      ? Math.round(amount * 100)
      : typeof amount === "string"
        ? parsePrice(amount)
        : null;
  if (!cents || Number.isNaN(cents) || cents < 0 || cents > PRICE_MAX_CENTS) {
    return null;
  }
  return { cents, currency: currency.trim().toUpperCase() };
}

/** Only one price: a range ("from €20") isn't this product's price. */
function productPrice(product: Json): LinkPage["price"] {
  for (const offer of offersOf(product)) {
    if (!isObject(offer)) continue;
    const range = offer.highPrice !== undefined;
    const price = toPrice(
      offer.price ??
        // Casa del Libro writes it so.
        offer.Price ??
        (!range || offer.highPrice === offer.lowPrice
          ? offer.lowPrice
          : undefined),
      offer.priceCurrency,
    );
    if (price) return price;
  }
  return null;
}

/** What stands between a product, its author and the shop in a title. */
const TITLE_BREAK = /\s+[|·–—-]\s+|\s*\|\s*|\s*:\s+/gu;

/**
 * "Bolide | LEGO® Shop" → "Bolide", "Tintín : Hergé: Amazon.es: Libros" →
 * "Tintín : Hergé", "Shop.es: Scarf" → "Scarf"; only the shop → null.
 */
function withoutSite(title: string, site: string | null, host: string) {
  const squash = (text: string) => text.toLowerCase().replace(/\s+/gu, "");
  const shop = host.split(".").at(-2) ?? host;
  const names = [site, host, shop].filter((name) => name !== null).map(squash);
  // "LEGO® Shop" is the shop; "LEGO Bolide 42162 Agile Blue" isn't.
  const isSite = (part: string) => {
    const text = squash(part);
    return (
      names.includes(text) ||
      (text.includes(shop) && text.length <= shop.length + 8)
    );
  };
  // Each part with where it and the break before it start.
  const parts: { text: string; start: number; cut: number }[] = [];
  let start = 0;
  let cut = 0;
  for (const match of title.matchAll(TITLE_BREAK)) {
    parts.push({ text: title.slice(start, match.index), start, cut });
    cut = match.index;
    start = match.index + match[0].length;
  }
  parts.push({ text: title.slice(start), start, cut });

  const first = parts.findIndex(({ text }) => !isSite(text));
  if (first < 0) return null;
  const after = parts.slice(first + 1).find(({ text }) => isSite(text));
  return title.slice(parts[first].start, after?.cut).trim() || null;
}

/** Pages that answer 200 to say there's no page, or to ask who you are. */
const NOT_A_PRODUCT =
  /just a moment|access denied|robot|captcha|are you human|not found|no encontrad|не знайден|не найден|\b40[34]\b|sign in|log in/iu;

/**
 * `asked` — the link, `opened` — where it led. A page the shop sent us to
 * instead of a product that's gone counts only if it's a product itself.
 */
export function readLinkPage(
  html: string,
  asked: string,
  opened: string,
): LinkPage {
  const product = findProduct(html);
  const meta = metaTags(html);
  const wanted = slugName(asked);
  const elsewhere = wanted !== null && slugName(opened) !== wanted;
  const isProduct =
    product !== null || /product/iu.test(meta.get("og:type") ?? "");
  if (elsewhere && !isProduct) return { name: null, price: null };

  const title = clean(
    meta.get("og:title") ?? /<title[^>]*>([^<]*)/iu.exec(html)?.[1],
  );
  const fromTitle =
    title && !NOT_A_PRODUCT.test(title)
      ? withoutSite(
          title,
          clean(meta.get("og:site_name")),
          urlLabel(opened).toLowerCase(),
        )
      : null;
  return {
    name: clean(product?.name) ?? fromTitle,
    price:
      (product && productPrice(product)) ??
      toPrice(
        meta.get("product:price:amount") ?? meta.get("og:price:amount"),
        meta.get("product:price:currency") ?? meta.get("og:price:currency"),
      ),
  };
}
