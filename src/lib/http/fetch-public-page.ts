import "server-only";
import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { isPublicAddress } from "./public-address";

// sprint-27-tasks.md S27-06 — an HTML page from a link someone typed. The
// address is checked as the connection is made (every redirect too), so a
// name can't answer with one address to a check and another to the request.

const TIMEOUT_MS = 6_000;
const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;

/** dns.lookup that fails when any address of the name isn't public. */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (
      addresses.length === 0 ||
      !addresses.every(({ address }) => isPublicAddress(address))
    ) {
      return callback(new Error("Not a public address"), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function allowed(url: URL): boolean {
  const host = url.hostname.replace(/^\[|\]$/gu, "");
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    // An address in the link itself never goes through the lookup.
    (isIP(host) === 0 || isPublicAddress(host))
  );
}

function open(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  const send = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    send(
      url,
      {
        agent: false,
        lookup: publicLookup,
        signal,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "gzip, br, deflate",
          "Accept-Language": "en,es;q=0.8,uk;q=0.7",
          "User-Agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
        },
      },
      resolve,
    )
      .on("error", reject)
      .end();
  });
}

function decompressed(response: IncomingMessage): Readable {
  const decoder = decoderFor(response.headers["content-encoding"]);
  if (!decoder) return response;
  response.on("error", (error) => decoder.destroy(error));
  return response.pipe(decoder);
}

function decoderFor(encoding: string | undefined) {
  switch (encoding?.toLowerCase()) {
    case "gzip":
      return createGunzip();
    case "br":
      return createBrotliDecompress();
    case "deflate":
      return createInflate();
    default:
      return null;
  }
}

/** Up to MAX_BYTES as unpacked: what matters is near the top. */
async function readText(response: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of decompressed(response)) {
    chunks.push(chunk as Buffer);
    size += (chunk as Buffer).length;
    if (size >= MAX_BYTES) break;
  }
  response.destroy();
  const charset =
    /charset=["']?([\w-]+)/iu.exec(
      response.headers["content-type"] ?? "",
    )?.[1] ?? "utf-8";
  const bytes = Buffer.concat(chunks).subarray(0, MAX_BYTES);
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** The page and where it was found; null — refused, gone or not a page. */
export async function fetchPublicPage(
  link: string,
): Promise<{ html: string; url: string } | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    let url = new URL(link);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!allowed(url)) return null;
      const response = await open(url, signal);
      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400 && response.headers.location) {
        response.destroy();
        url = new URL(response.headers.location, url);
        continue;
      }
      if (
        status !== 200 ||
        !/html/iu.test(response.headers["content-type"] ?? "")
      ) {
        response.destroy();
        return null;
      }
      return { html: await readText(response), url: url.href };
    }
    return null;
  } catch {
    // Refused, timed out, not a public address: the item keeps its name.
    return null;
  }
}
