import { describe, expect, it } from "vitest";
import { selectOrphans, sweepRefusal, type StoredBlob } from "@/lib/orphan-blobs";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-23T12:00:00Z");
const host = "https://abc.public.blob.vercel-storage.com";
const job = "0cc1c4a1-c380-4882-a9b0-5b056ecce7cb";

function blob(pathname: string, ageMs: number): StoredBlob {
  return { url: `${host}/${pathname}`, pathname, size: 1000, uploadedAt: new Date(now.getTime() - ageMs) };
}

const full = blob(`EcyUPjUM/${job}-8hefIacM7fj83y9CwEebTQyVNqaKUd.jpg`, 2 * HOUR);
const thumb = blob(`EcyUPjUM/${job}-thumb-FHR4jYe3ZhEHwGZF7jrX6c003x2HPI.jpg`, 2 * HOUR);

describe("selectOrphans", () => {
  it("never selects a referenced blob, however old", () => {
    const { unreferenced, candidates } = selectOrphans([full, thumb], new Set([full.url, thumb.url]), now, HOUR);
    expect(unreferenced).toEqual([]);
    expect(candidates).toEqual([]);
  });

  it("selects old unreferenced upload-path blobs, full and thumb", () => {
    const { candidates } = selectOrphans([full, thumb], new Set(), now, HOUR);
    expect(candidates).toEqual([full, thumb]);
  });

  it("holds back an unreferenced blob younger than the age floor", () => {
    const fresh = blob(`EcyUPjUM/${job}-abc123.jpg`, HOUR - 1);
    const { tooNew, candidates } = selectOrphans([fresh], new Set(), now, HOUR);
    expect(tooNew).toEqual([fresh]);
    expect(candidates).toEqual([]);
  });

  it("leaves anything that isn't an upload path alone", () => {
    const others = [
      blob("favicon.png", 100 * HOUR),
      blob(`EcyUPjUM/${job}-abc123.png`, 100 * HOUR),
      blob(`nested/EcyUPjUM/${job}-abc123.jpg`, 100 * HOUR),
      blob(`short/${job}-abc123.jpg`, 100 * HOUR),
    ];
    const { unknownShape, candidates } = selectOrphans(others, new Set(), now, HOUR);
    expect(unknownShape).toEqual(others);
    expect(candidates).toEqual([]);
  });
});

describe("sweepRefusal", () => {
  it("allows a normal sweep", () => {
    expect(sweepRefusal(1000, 990, 10)).toBeNull();
  });

  it("allows an empty store", () => {
    expect(sweepRefusal(0, 0, 0)).toBeNull();
  });

  it("refuses when no photo URLs were read", () => {
    expect(sweepRefusal(1000, 0, 0)).toMatch(/No photo URLs/);
  });

  it("refuses when more than a quarter of the store would go", () => {
    expect(sweepRefusal(1000, 700, 250)).toBeNull();
    expect(sweepRefusal(1000, 700, 251)).toMatch(/251 of 1000/);
  });
});
