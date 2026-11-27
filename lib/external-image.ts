// Server-side fetching of an author-pasted outside image
// (016-external-images/plan.md §3). The one place this site's server makes
// a request to an address someone typed, so it's the feature's whole attack
// surface: used both at add time (attachExternalImage's "is this really an
// image?" check) and by the gated /api/external-image proxy route.
//
// Server-only by construction — the node:http/https/dns/net imports can't
// be bundled for the browser. The editor's client-side check is just "is it
// an http(s) URL"; this module is the authority.

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { LookupFunction } from "node:net";
import type { Readable } from "node:stream";

export const MAX_SOURCE_URL_LENGTH = 2048;
// Under Vercel Functions' documented 4.5 MB response-body limit, so a
// buffered response is always servable (plan §3).
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const DEADLINE_MS = 8000;
// Generic, no personal details (hosts like Wikimedia reject anonymous UAs).
const USER_AGENT = "TravelBlogImageProxy/1.0 (private family blog)";

export type ImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif";
const ALLOWED_TYPES: ReadonlySet<string> = new Set<ImageType>([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export type FetchFailure = "invalid-url" | "blocked-host" | "not-image" | "too-large" | "unreachable";

export type FetchResult =
  | {
      ok: true;
      status: 200;
      bytes: Buffer;
      contentType: ImageType;
      etag?: string;
      lastModified?: string;
    }
  | { ok: true; status: 304; etag?: string; lastModified?: string }
  | { ok: false; reason: FetchFailure };

// ---------------------------------------------------------------------------
// Address policy: public unicast only.

const blockedV4 = new net.BlockList();
for (const [prefix, bits] of [
  ["0.0.0.0", 8], // "this network" / unspecified
  ["10.0.0.0", 8], // RFC 1918
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, incl. cloud metadata 169.254.169.254
  ["172.16.0.0", 12], // RFC 1918
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // RFC 1918
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 3], // multicast + reserved + broadcast (224/4 + 240/4)
] as const) {
  blockedV4.addSubnet(prefix, bits, "ipv4");
}

// IPv6 is allow-listed to global unicast (2000::/3), which by itself
// excludes ::, ::1, IPv4-mapped/compatible (::ffff:0:0/96, ::/96), NAT64
// 64:ff9b::/96, ULA fc00::/7, link-local fe80::/10, and multicast ff00::/8.
// Then the ranges inside 2000::/3 that can embed or tunnel to an arbitrary
// IPv4 address, or are documentation-only, are blocked on top.
const globalUnicastV6 = new net.BlockList();
globalUnicastV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new net.BlockList();
for (const [prefix, bits] of [
  ["2001::", 32], // Teredo
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4
] as const) {
  blockedV6.addSubnet(prefix, bits, "ipv6");
}

export function isBlockedAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return blockedV4.check(address, "ipv4");
  if (family === 6) {
    if (!globalUnicastV6.check(address, "ipv6")) return true;
    return blockedV6.check(address, "ipv6");
  }
  // Not an IP at all — refuse rather than guess.
  return true;
}

// ---------------------------------------------------------------------------
// URL policy.

// Returns the parsed URL if it's one this module is willing to request, else
// null. Applied to the pasted link and again to every redirect target.
export function parseExternalImageUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_SOURCE_URL_LENGTH) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  // URL normalizes a scheme's default port to "".
  if (url.port !== "" && url.port !== "80" && url.port !== "443") return null;
  if (!url.hostname) return null;
  if (url.href.length > MAX_SOURCE_URL_LENGTH) return null;

  // An IP-literal host never goes through the connect-time lookup (Node
  // skips DNS for one), so it's checked here instead.
  const literal = stripBrackets(url.hostname);
  if (net.isIP(literal) && isBlockedAddress(literal)) return null;

  return url;
}

function stripBrackets(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
}

// ---------------------------------------------------------------------------
// Connect-time address check (Thinker review BLOCKER 1): the check runs
// inside the socket's own DNS lookup, so the address that was checked is
// the address that gets connected — no window for DNS rebinding between a
// separate pre-check and the connect, on the first hop or any redirect.
// Every resolved address must be allowed (one blocked answer refuses the
// whole host), and IPv4 is preferred.

type Resolver = (
  hostname: string,
  callback: (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void,
) => void;

const systemResolver: Resolver = (hostname, callback) =>
  dns.lookup(hostname, { all: true, verbatim: true }, callback);

export class BlockedHostError extends Error {
  code = "EBLOCKEDHOST";
  constructor(hostname: string) {
    super(`Refusing to connect to non-public address for ${hostname}`);
  }
}

export function createSafeLookup(resolve: Resolver = systemResolver): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname, (err, addresses) => {
      if (err) return callback(err, "", 0);
      if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
        return callback(new BlockedHostError(hostname), "", 0);
      }
      const wanted = options.family === 4 || options.family === 6 ? options.family : null;
      const usable = (wanted ? addresses.filter((a) => a.family === wanted) : addresses)
        .slice()
        .sort((a, b) => a.family - b.family);
      if (usable.length === 0) {
        const notFound: NodeJS.ErrnoException = new Error(`No usable address for ${hostname}`);
        notFound.code = "ENOTFOUND";
        return callback(notFound, "", 0);
      }
      // Node's autoSelectFamily asks for every address (options.all) and
      // expects an array back; older callers expect one address + family.
      if (options.all) {
        (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, usable);
      } else {
        callback(null, usable[0].address, usable[0].family);
      }
    });
  };
}

const safeLookup = createSafeLookup();

// ---------------------------------------------------------------------------
// Response interpretation (pure).

export function normalizeContentType(header: string | undefined): string | null {
  if (!header) return null;
  return header.split(";")[0].trim().toLowerCase() || null;
}

// The image's real type, from its first bytes — what's actually served,
// regardless of what the upstream header claimed.
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const b = bytes;
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...b.subarray(start, Math.min(end, b.length)));

  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    ascii(1, 4) === "PNG" &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  ) {
    return "image/png";
  }
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 16 && ascii(4, 8) === "ftyp") {
    // ISO-BMFF: major brand at 8..12, compatible brands after the minor
    // version (12..16) up to the ftyp box's end.
    const boxSize = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
    const end = Math.min(boxSize > 0 ? boxSize : b.length, b.length);
    const brands = [ascii(8, 12)];
    for (let i = 16; i + 4 <= end; i += 4) brands.push(ascii(i, i + 4));
    if (brands.includes("avif") || brands.includes("avis")) return "image/avif";
  }
  return null;
}

export type ResponseStep =
  | { kind: "redirect"; url: URL }
  | { kind: "not-modified" }
  | { kind: "body" }
  | { kind: "fail"; reason: FetchFailure };

export function interpretResponse(
  status: number,
  headers: { location?: string; contentType?: string; contentLength?: string },
  currentUrl: URL,
): ResponseStep {
  if ([301, 302, 303, 307, 308].includes(status)) {
    if (!headers.location) return { kind: "fail", reason: "unreachable" };
    let next: URL;
    try {
      next = new URL(headers.location, currentUrl);
    } catch {
      return { kind: "fail", reason: "invalid-url" };
    }
    const allowed = parseExternalImageUrl(next.href);
    return allowed ? { kind: "redirect", url: allowed } : { kind: "fail", reason: "blocked-host" };
  }
  if (status === 304) return { kind: "not-modified" };
  if (status !== 200) return { kind: "fail", reason: "unreachable" };

  const type = normalizeContentType(headers.contentType);
  if (!type || !ALLOWED_TYPES.has(type)) return { kind: "fail", reason: "not-image" };
  if (headers.contentLength !== undefined) {
    const length = Number(headers.contentLength);
    if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) {
      return { kind: "fail", reason: "too-large" };
    }
  }
  return { kind: "body" };
}

// Reads a body fully, aborting as soon as it passes `cap` bytes — covers a
// missing or lying Content-Length.
export async function readCapped(
  stream: Readable,
  cap: number,
): Promise<{ ok: true; bytes: Buffer } | { ok: false }> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > cap) {
      stream.destroy();
      return { ok: false };
    }
    chunks.push(buf);
  }
  return { ok: true, bytes: Buffer.concat(chunks, total) };
}

// ---------------------------------------------------------------------------
// The fetch itself.

function requestOnce(
  url: URL,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.request(url, {
      method: "GET",
      headers,
      lookup: safeLookup,
      signal,
    });
    req.on("response", resolve);
    req.on("error", reject);
    req.end();
  });
}

function headerString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function fetchExternalImage(
  rawUrl: string,
  conditional?: { etag?: string; lastModified?: string },
): Promise<FetchResult> {
  let url = parseExternalImageUrl(rawUrl);
  if (!url) return { ok: false, reason: "invalid-url" };

  // One deadline for the whole thing: connect, every redirect hop, and the
  // body read — so a drip-feeding upstream can't keep a function running.
  const signal = AbortSignal.timeout(DEADLINE_MS);
  const headers: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept: "image/avif,image/webp,image/*;q=0.8",
  };
  if (conditional?.etag) headers["If-None-Match"] = conditional.etag;
  if (conditional?.lastModified) headers["If-Modified-Since"] = conditional.lastModified;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await requestOnce(url, headers, signal);
      const step = interpretResponse(
        res.statusCode ?? 0,
        {
          location: headerString(res.headers.location),
          contentType: headerString(res.headers["content-type"]),
          contentLength: headerString(res.headers["content-length"]),
        },
        url,
      );
      const etag = headerString(res.headers.etag);
      const lastModified = headerString(res.headers["last-modified"]);

      if (step.kind !== "body") res.resume(); // discard any body
      if (step.kind === "fail") return { ok: false, reason: step.reason };
      if (step.kind === "redirect") {
        url = step.url;
        continue;
      }
      if (step.kind === "not-modified") {
        return conditional
          ? { ok: true, status: 304, etag, lastModified }
          : { ok: false, reason: "unreachable" };
      }

      const read = await readCapped(res, MAX_IMAGE_BYTES);
      if (!read.ok) return { ok: false, reason: "too-large" };
      const sniffed = sniffImageType(read.bytes);
      if (!sniffed) return { ok: false, reason: "not-image" };
      return { ok: true, status: 200, bytes: read.bytes, contentType: sniffed, etag, lastModified };
    }
    return { ok: false, reason: "unreachable" }; // too many redirects
  } catch (error) {
    // Checked by code too: a lookup error can surface wrapped or re-thrown
    // by net's connect path rather than as the same instance.
    if (
      error instanceof BlockedHostError ||
      (error as NodeJS.ErrnoException | null)?.code === "EBLOCKEDHOST"
    ) {
      return { ok: false, reason: "blocked-host" };
    }
    return { ok: false, reason: "unreachable" };
  }
}

// Author-facing wording for an add-time failure.
export function describeFetchFailure(reason: FetchFailure): string {
  switch (reason) {
    case "invalid-url":
      return "That doesn't look like a YouTube or image link.";
    case "blocked-host":
      return "That link points somewhere the site won't fetch from.";
    case "not-image":
      return "That link isn't a JPEG, PNG, WebP, GIF, or AVIF image.";
    case "too-large":
      return "That image is over 4 MB — try linking a smaller version of it.";
    case "unreachable":
      return "Couldn't load an image from that link.";
  }
}
