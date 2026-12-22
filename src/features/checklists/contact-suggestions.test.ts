import { describe, expect, it } from "vitest";
import { suggestContacts } from "./contact-suggestions";

const contacts = [
  { email: "Andriy@example.com", name: "Andriy Koval" },
  { email: "olena@example.com", name: null },
];
const emails = (typed: string) =>
  suggestContacts(contacts, typed).map((contact) => contact.email);

describe("suggestContacts", () => {
  it("waits for three characters", () => {
    expect(emails("")).toEqual([]);
    expect(emails("an")).toEqual([]);
    expect(emails(" an ")).toEqual([]);
    expect(emails("and")).toEqual(["Andriy@example.com"]);
  });

  it("matches the start of the email or of a word in the name", () => {
    expect(emails("OLE")).toEqual(["olena@example.com"]);
    expect(emails("kov")).toEqual(["Andriy@example.com"]);
    expect(emails("andriy k")).toEqual(["Andriy@example.com"]);
    expect(emails("example")).toEqual([]);
  });
});
