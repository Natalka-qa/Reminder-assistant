import { describe, expect, it } from "vitest";
import { splitItems } from "./checklist-items";
import { nameFromUrl } from "./link-name";

describe("nameFromUrl", () => {
  it.each([
    [
      "https://www.lego.com/es-es/product/bugatti-bolide-agile-blue-42162",
      "Bugatti bolide agile blue 42162",
    ],
    [
      "https://www.amazon.es/Taza-Termo-Acero/dp/B0ABC12345/ref=sr_1_1?x=1",
      "Taza Termo Acero",
    ],
    [
      "https://www.zara.com/es/es/camisa-lino-p01234567.html?v1=2",
      "Camisa lino",
    ],
    [
      "https://www.ikea.com/es/es/p/billy-libreria-blanco-00263850/",
      "Billy libreria blanco",
    ],
    [
      "https://shop.ua/%D1%87%D0%B0%D1%88%D0%BA%D0%B0-%D0%B1%D1%96%D0%BB%D0%B0/",
      "Чашка біла",
    ],
    ["https://www.apple.com/es/shop/buy-airpods/airpods-4", "Airpods 4"],
    ["https://www.thomann.de/es/yamaha_c40.htm", "Yamaha c40"],
    ["https://www.amazon.es/dp/B0ABC12345", "amazon.es"],
    ["https://amzn.eu/d/abc123", "amzn.eu"],
    ["https://shop.com/%E0%A4%A", "shop.com"],
  ])("%s → %s", (url, name) => {
    expect(nameFromUrl(url)).toBe(name);
  });
});

describe("a link alone in the add row", () => {
  it("is an item named from it, with a price typed next to it", () => {
    const url = "https://www.lego.com/product/bugatti-bolide-42162";
    expect(splitItems(`${url} €45`)).toEqual([
      { text: "Bugatti bolide 42162", note: null, url, priceCents: 4500 },
    ]);
  });

  it("leaves a price alone out, as before", () => {
    expect(splitItems("€45")).toEqual([]);
  });
});
