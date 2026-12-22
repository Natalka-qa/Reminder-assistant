import { describe, expect, it } from "vitest";
import { fetchPublicPage, publicLookup } from "./fetch-public-page";
import { isPublicAddress } from "./public-address";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "172.15.0.1", "172.32.0.1", "2606:4700::1111"])(
    "%s is public",
    (address) => expect(isPublicAddress(address)).toBe(true),
  );

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.202",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "localhost",
  ])("%s is not", (address) => expect(isPublicAddress(address)).toBe(false));
});

describe("fetchPublicPage", () => {
  it.each([
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://[::1]/",
    "http://localhost/",
    "http://169.254.169.254/latest/meta-data/",
    "https://example.com:8443/",
    "https://user:pass@example.com/",
    "file:///etc/passwd",
    "not a link",
  ])("refuses %s", async (link) => {
    expect(await fetchPublicPage(link)).toBeNull();
  });
});

describe("publicLookup", () => {
  it("fails for a name that leads to this machine", async () => {
    const error = await new Promise((resolve) =>
      publicLookup("localhost", {}, (problem) => resolve(problem)),
    );
    expect(String(error)).toContain("Not a public address");
  });
});
