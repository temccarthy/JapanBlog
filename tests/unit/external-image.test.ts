import { Readable } from "node:stream";
import type { LookupAddress } from "node:dns";
import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_BYTES,
  createSafeLookup,
  fetchExternalImage,
  interpretResponse,
  isBlockedAddress,
  normalizeContentType,
  parseExternalImageUrl,
  readCapped,
  sniffImageType,
} from "@/lib/external-image";

describe("isBlockedAddress", () => {
  it.each([
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "100.64.0.1",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.1",
    "192.0.2.1",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "239.255.255.250",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::127.0.0.1",
    "64:ff9b::a00:1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "ff02::1",
    "2001::1",
    "2001:db8::1",
    "2002:7f00:1::1",
    "not-an-ip",
  ])("blocks %s", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "198.20.0.1", "2606:4700:4700::1111", "2a00:1450::1"])(
    "allows public %s",
    (address) => {
      expect(isBlockedAddress(address)).toBe(false);
    },
  );
});

describe("parseExternalImageUrl", () => {
  it("accepts an https image link, with or without an extension", () => {
    expect(parseExternalImageUrl("  https://upload.wikimedia.org/a/b.jpg  ")?.href).toBe(
      "https://upload.wikimedia.org/a/b.jpg",
    );
    expect(parseExternalImageUrl("https://images.example.com/x?id=42&w=800")).not.toBeNull();
    expect(parseExternalImageUrl("http://example.com:80/a.png")).not.toBeNull();
    expect(parseExternalImageUrl("https://example.com:443/a.png")).not.toBeNull();
  });

  it.each([
    "",
    "not a url",
    "ftp://example.com/a.jpg",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "https://user:pass@example.com/a.jpg",
    "https://example.com:8080/a.jpg",
    "http://127.0.0.1/a.jpg",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/a.jpg",
    "http://[::ffff:7f00:1]/a.jpg",
    "http://0x7f000001/a.jpg", // WHATWG URL normalizes this to 127.0.0.1
    "http://2130706433/a.jpg", // ...and this
    `https://example.com/${"a".repeat(2048)}`,
  ])("rejects %s", (input) => {
    expect(parseExternalImageUrl(input)).toBeNull();
  });
});

describe("createSafeLookup", () => {
  const addr = (address: string): LookupAddress => ({
    address,
    family: address.includes(":") ? 6 : 4,
  });

  function run(addresses: LookupAddress[], options: { all?: boolean; family?: number } = {}) {
    const lookup = createSafeLookup((_host, cb) => cb(null, addresses));
    return new Promise<{ err: NodeJS.ErrnoException | null; result: unknown; family?: number }>(
      (resolve) => {
        lookup("img.example", options as never, ((err: NodeJS.ErrnoException | null, result: unknown, family?: number) =>
          resolve({ err, result, family })) as never);
      },
    );
  }

  it("refuses a host if any resolved address is blocked (no partial trust)", async () => {
    const { err } = await run([addr("93.184.216.34"), addr("127.0.0.1")]);
    expect((err as NodeJS.ErrnoException).code).toBe("EBLOCKEDHOST");
  });

  it("refuses a host resolving only to the metadata address", async () => {
    const { err } = await run([addr("169.254.169.254")]);
    expect((err as NodeJS.ErrnoException).code).toBe("EBLOCKEDHOST");
  });

  it("returns a single address (IPv4 preferred) in the non-all form", async () => {
    const { err, result, family } = await run([addr("2606:4700::1"), addr("93.184.216.34")]);
    expect(err).toBeNull();
    expect(result).toBe("93.184.216.34");
    expect(family).toBe(4);
  });

  it("returns every checked address in the all form (autoSelectFamily)", async () => {
    const { err, result } = await run([addr("2606:4700::1"), addr("93.184.216.34")], { all: true });
    expect(err).toBeNull();
    expect(result).toEqual([addr("93.184.216.34"), addr("2606:4700::1")]);
  });

  it("passes resolver errors through", async () => {
    const lookup = createSafeLookup((_host, cb) => {
      const e: NodeJS.ErrnoException = new Error("nope");
      e.code = "ENOTFOUND";
      cb(e, []);
    });
    const err = await new Promise<NodeJS.ErrnoException | null>((resolve) =>
      lookup("x.example", {} as never, ((e: NodeJS.ErrnoException | null) => resolve(e)) as never),
    );
    expect(err?.code).toBe("ENOTFOUND");
  });
});

describe("interpretResponse", () => {
  const here = new URL("https://img.example/path/a.jpg");

  it("resolves a relative redirect against the current URL", () => {
    const step = interpretResponse(302, { location: "../b.png" }, here);
    expect(step).toEqual({ kind: "redirect", url: new URL("https://img.example/b.png") });
  });

  it.each([
    "http://127.0.0.1/a.jpg",
    "http://[::1]/",
    "file:///etc/passwd",
    "https://img.example:8443/a.jpg",
  ])("refuses a redirect to %s", (location) => {
    expect(interpretResponse(301, { location }, here)).toEqual({
      kind: "fail",
      reason: "blocked-host",
    });
  });

  it("accepts an allowed image type and rejects others, including SVG", () => {
    expect(interpretResponse(200, { contentType: "image/JPEG; charset=binary" }, here)).toEqual({
      kind: "body",
    });
    for (const contentType of ["image/svg+xml", "text/html", "application/octet-stream", undefined]) {
      expect(interpretResponse(200, { contentType }, here)).toEqual({
        kind: "fail",
        reason: "not-image",
      });
    }
  });

  it("rejects an advertised oversize body before reading it", () => {
    expect(
      interpretResponse(
        200,
        { contentType: "image/png", contentLength: String(MAX_IMAGE_BYTES + 1) },
        here,
      ),
    ).toEqual({ kind: "fail", reason: "too-large" });
  });

  it("treats 304 as not-modified and other statuses as unreachable", () => {
    expect(interpretResponse(304, {}, here)).toEqual({ kind: "not-modified" });
    expect(interpretResponse(404, {}, here)).toEqual({ kind: "fail", reason: "unreachable" });
    expect(interpretResponse(302, {}, here)).toEqual({ kind: "fail", reason: "unreachable" });
  });
});

describe("normalizeContentType", () => {
  it("strips parameters and lowercases", () => {
    expect(normalizeContentType(" Image/PNG ; foo=bar")).toBe("image/png");
    expect(normalizeContentType(undefined)).toBeNull();
  });
});

describe("sniffImageType", () => {
  const bytes = (...parts: (number[] | string)[]) =>
    Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

  it("recognises each allowed format by signature", () => {
    expect(sniffImageType(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(bytes("GIF89a"))).toBe("image/gif");
    expect(sniffImageType(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("image/webp");
    expect(sniffImageType(bytes([0, 0, 0, 0x1c], "ftypavif", [0, 0, 0, 0], "mif1miaf"))).toBe(
      "image/avif",
    );
    expect(sniffImageType(bytes([0, 0, 0, 0x18], "ftypmif1", [0, 0, 0, 0], "avif"))).toBe(
      "image/avif",
    );
  });

  it("rejects SVG, HTML, and other ISO-BMFF (e.g. mp4)", () => {
    expect(sniffImageType(bytes("<svg xmlns="))).toBeNull();
    expect(sniffImageType(bytes("<!doctype html>"))).toBeNull();
    expect(sniffImageType(bytes([0, 0, 0, 0x18], "ftypisom", [0, 0, 0, 0], "mp41"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("readCapped", () => {
  it("returns the whole body when under the cap", async () => {
    const result = await readCapped(Readable.from([Buffer.from("ab"), Buffer.from("cd")]), 4);
    expect(result).toEqual({ ok: true, bytes: Buffer.from("abcd") });
  });

  it("aborts once the running total passes the cap (lying/missing Content-Length)", async () => {
    const result = await readCapped(Readable.from([Buffer.from("abc"), Buffer.from("de")]), 4);
    expect(result).toEqual({ ok: false });
  });
});

describe("fetchExternalImage", () => {
  it("refuses a blocked literal before making any request", async () => {
    expect(await fetchExternalImage("http://127.0.0.1/a.png")).toEqual({
      ok: false,
      reason: "invalid-url",
    });
  });

  it("refuses a hostname that resolves to loopback at connect time", async () => {
    expect(await fetchExternalImage("http://localhost/a.png")).toEqual({
      ok: false,
      reason: "blocked-host",
    });
  });
});
