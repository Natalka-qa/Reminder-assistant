import { describe, expect, it } from "vitest";
import { readLinkPage } from "./link-page";

const URL = "https://www.shop.es/p/red-wool-scarf-123";
const read = (html: string, opened = URL) => readLinkPage(html, URL, opened);
const ld = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

describe("readLinkPage", () => {
  it("takes the page's product first", () => {
    expect(
      read(
        `<title>Shop</title><script type="application/ld+json">{bad</script>` +
          ld({
            "@graph": [
              { "@type": "BreadcrumbList" },
              {
                "@type": ["Product"],
                name: "Red wool scarf &amp; hat",
                offers: [{ price: "20.50", priceCurrency: "eur" }],
              },
            ],
          }),
      ),
    ).toEqual({
      name: "Red wool scarf & hat",
      price: { cents: 2050, currency: "EUR" },
    });
  });

  it("doesn't take a range for a price", () => {
    const offers = { lowPrice: 10, highPrice: 30, priceCurrency: "EUR" };
    const page = ld({ "@type": "Product", name: "Scarf", offers });
    expect(read(page).price).toBeNull();
    const same = { ...offers, highPrice: 10 };
    expect(
      read(ld({ "@type": "Product", name: "Scarf", offers: same })).price,
    ).toEqual({ cents: 1000, currency: "EUR" });
  });

  it("reads a misspelt Price", () => {
    const offers = [{ Price: "23.5", priceCurrency: "EUR" }];
    const page = ld({ "@type": "Product", name: "Book", offers });
    expect(read(page).price).toEqual({ cents: 2350, currency: "EUR" });
  });

  it("takes a book's price from its only edition", () => {
    const edition = (price: number) => ({
      "@type": ["Product", "Book"],
      offers: [{ price, priceCurrency: "EUR" }],
    });
    const book = (...prices: number[]) =>
      read(
        ld({ "@type": "Book", name: "Book", workExample: prices.map(edition) }),
      ).price;
    expect(book(23.5)).toEqual({ cents: 2350, currency: "EUR" });
    expect(book(23.5, 9)).toBeNull();
  });

  it("falls back to Open Graph, then the title, without the shop", () => {
    expect(
      read(
        `<meta content="Red scarf | Shop.es" property="og:title">
         <meta property='product:price:amount' content='15'>
         <meta property="product:price:currency" content="EUR">`,
      ),
    ).toEqual({
      name: "Red scarf",
      price: { cents: 1500, currency: "EUR" },
    });
    expect(read("<title>\n Wi-Fi scarf - 2 m - Shop \n</title>").name).toBe(
      "Wi-Fi scarf - 2 m",
    );
    expect(read("<title>Shop.es: Red scarf</title>").name).toBe("Red scarf");
  });

  it("cuts from the shop's name on, wherever it stands", () => {
    expect(
      readLinkPage(
        "<title>El Principito (edición original) : Saint Exupery: Amazon.es: Books</title>",
        "https://www.amazon.es/dp/8498381495",
        "https://www.amazon.es/dp/8498381495",
      ).name,
    ).toBe("El Principito (edición original) : Saint Exupery");
    expect(read("<title>Shopping bag, large | Shop</title>").name).toBe(
      "Shopping bag, large",
    );
  });

  it("gives no name from a wall, an error or the shop alone", () => {
    for (const title of [
      "Just a moment...",
      "Access Denied",
      "Documento no encontrado",
      "Shop.es",
    ]) {
      expect(read(`<title>${title}</title>`).name).toBeNull();
    }
    expect(read("").name).toBeNull();
  });

  it("doesn't take the catalogue a gone product leads to", () => {
    const catalogue = "https://www.shop.es/cat/all-products/";
    expect(read("<title>All products</title>", catalogue).name).toBeNull();
    expect(
      read(ld({ "@type": "Product", name: "Scarf" }), catalogue).name,
    ).toBe("Scarf");
  });

  it("survives data of the wrong type", () => {
    expect(
      read(ld({ "@type": "Product", name: { a: 1 }, offers: "none" })),
    ).toEqual({ name: null, price: null });
    expect(read(ld(null))).toEqual({ name: null, price: null });
  });
});
