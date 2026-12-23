import { describe, expect, it } from "vitest";
import { selectOrphans, selectUnusedPhotos, sweepRefusal, type StoredBlob } from "@/lib/orphan-blobs";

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

describe("selectUnusedPhotos", () => {
  const DAY = 24 * HOUR;
  const oldFull = blob(`EcyUPjUM/${job}-8hefIacM7fj83y9CwEebTQyVNqaKUd.jpg`, 2 * DAY);
  const oldThumb = blob(`EcyUPjUM/${job}-thumb-FHR4jYe3ZhEHwGZF7jrX6c.jpg`, 2 * DAY);
  type Photo = Parameters<typeof selectUnusedPhotos>[0][number];
  const photo: Photo = {
    id: "ph1",
    blobUrl: oldFull.url,
    thumbUrl: oldThumb.url,
    attached: false,
  };
  const select = (overrides: Partial<Photo>, blobs = [oldFull, oldThumb]) =>
    selectUnusedPhotos([{ ...photo, ...overrides }], blobs, now, DAY);

  it("selects an unattached photo with both its files", () => {
    expect(select({})).toEqual([{ id: "ph1", files: [oldFull, oldThumb] }]);
  });

  it("selects one that never had a thumbnail", () => {
    expect(select({ thumbUrl: null })).toEqual([{ id: "ph1", files: [oldFull] }]);
  });

  it("leaves a photo that a post or gallery uses", () => {
    expect(select({ attached: true })).toEqual([]);
  });

  it("leaves one until every file is a day old", () => {
    const newFull = { ...oldFull, uploadedAt: new Date(now.getTime() - DAY + 1) };
    const newThumb = { ...oldThumb, uploadedAt: new Date(now.getTime() - DAY + 1) };
    expect(select({}, [newFull, newThumb])).toEqual([]);
    expect(select({}, [oldFull, newThumb])).toEqual([]);
  });

  it("leaves an outside image, which stores no file here", () => {
    expect(select({ blobUrl: null, thumbUrl: null })).toEqual([]);
  });

  it("leaves one whose age isn't known because a file isn't listed", () => {
    expect(select({}, [oldFull])).toEqual([]);
    expect(select({}, [])).toEqual([]);
  });

  it("leaves one whose file isn't at an upload path", () => {
    const odd = blob("favicon.jpg", 2 * DAY);
    expect(select({ blobUrl: odd.url }, [odd, oldThumb])).toEqual([]);
  });
});

describe("sweepRefusal", () => {
  it("allows a normal sweep", () => {
    expect(sweepRefusal(1000, 990, 10, 0)).toBeNull();
  });

  it("allows an empty store", () => {
    expect(sweepRefusal(0, 0, 0, 0)).toBeNull();
  });

  it("refuses when no photo URLs were read", () => {
    expect(sweepRefusal(1000, 0, 0, 0)).toMatch(/No photo URLs/);
  });

  it("refuses when more than a quarter of the store would go", () => {
    expect(sweepRefusal(1000, 700, 250, 0)).toBeNull();
    expect(sweepRefusal(1000, 700, 251, 0)).toMatch(/251 of 1000/);
  });

  it("refuses when every photo looks unused at once, though each is referenced", () => {
    // What a misread post_media would look like: no stray files, but every
    // photo's own files about to go.
    expect(sweepRefusal(1000, 1000, 0, 1000)).toMatch(/1000 of 1000/);
    expect(sweepRefusal(1000, 900, 100, 151)).toMatch(/251 of 1000/);
    expect(sweepRefusal(1000, 900, 100, 150)).toBeNull();
  });
});
