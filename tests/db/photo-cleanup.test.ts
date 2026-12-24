import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { photos, postMedia } from "@/lib/db/schema";
import { carryOutReclaim, planReclaim, reclaim } from "@/lib/stored-media";
import { store } from "./fakes";
import { daysAgo, helpers, startClean } from "./helpers";

beforeEach(startClean);

// A file in storage, named as the upload pipeline names them.
function file(daysOld = 3, suffix = "") {
  const pathname = `AbCd2345/${randomUUID()}${suffix}-r4nd0m.jpg`;
  const url = `https://store.example.test/${pathname}`;
  store.files.push({ url, pathname, size: 1, uploadedAt: daysAgo(daysOld) });
  return url;
}

async function photo({ daysOld = 3, postId }: { daysOld?: number; postId?: string } = {}) {
  const [row] = await db
    .insert(photos)
    .values({
      blobUrl: file(daysOld),
      thumbUrl: file(daysOld, "-thumb"),
      contentHash: randomUUID(),
    })
    .returning();
  if (postId) await db.insert(postMedia).values({ postId, photoId: row.id, position: 0 });
  return row;
}

// Enough photos in use that a couple of unused ones stay under the quarter of
// the store the cleanup will delete unattended.
async function photosInUse(count = 8) {
  const post = await helpers.createTestPost({ title: "Full of photos" });
  const kept = [];
  for (let i = 0; i < count; i++) kept.push(await photo({ postId: post.id }));
  return kept;
}

const rowIds = async () => (await db.select({ id: photos.id }).from(photos)).map((row) => row.id);
const fileUrls = () => store.files.map((stored) => stored.url);

describe("the daily photo cleanup", () => {
  it("deletes an unused photo, both its files, and a stray file", async () => {
    await photosInUse();
    const unused = await photo();
    const stray = file();

    await reclaim(new Date());

    expect(await rowIds()).not.toContain(unused.id);
    expect(fileUrls()).not.toContain(unused.blobUrl);
    expect(fileUrls()).not.toContain(unused.thumbUrl);
    expect(fileUrls()).not.toContain(stray);
    expect(store.files).toHaveLength(16);
  });

  it("keeps what is in use, too new, not recognised or not stored here", async () => {
    await photosInUse();
    const gallery = await helpers.createTestGallery({ title: "A gallery" });
    const inGallery = await photo({ postId: gallery.id });
    const justUploaded = await photo({ daysOld: 0.5 });
    const strayJustUploaded = file(0.5);
    store.files.push({
      url: "https://store.example.test/notes.txt",
      pathname: "notes.txt",
      size: 1,
      uploadedAt: daysAgo(30),
    });
    const [outside] = await db
      .insert(photos)
      .values({ sourceUrl: "https://elsewhere.example.test/cat.jpg" })
      .returning();
    const before = fileUrls();

    await reclaim(new Date());

    expect(await rowIds()).toEqual(
      expect.arrayContaining([inGallery.id, justUploaded.id, outside.id]),
    );
    expect(await rowIds()).toHaveLength(11);
    expect(fileUrls()).toEqual(before);
    expect(fileUrls()).toContain(strayJustUploaded);
  });

  it("deletes nothing when no photo rows are read", async () => {
    // One stray among many would pass the quarter rule; this stop is for an
    // empty or wrong database, where every file looks stray.
    for (let i = 0; i < 4; i++) file();
    const before = fileUrls();

    await expect(reclaim(new Date())).rejects.toThrow("No photo URLs");
    expect(fileUrls()).toEqual(before);
  });

  it("deletes nothing when more than a quarter of the files would go", async () => {
    await photosInUse(1);
    const unused = await photo();
    const before = fileUrls();

    await expect(reclaim(new Date())).rejects.toThrow("more than the sweep will delete");
    expect(fileUrls()).toEqual(before);
    expect(await rowIds()).toContain(unused.id);
  });

  it("keeps a photo attached between planning and deleting", async () => {
    await photosInUse();
    const rescued = await photo();
    const plan = await planReclaim(new Date());
    expect(plan.unused.map((unused) => unused.id)).toEqual([rescued.id]);

    const post = await helpers.createTestPost({ title: "Picked up just in time" });
    await db.insert(postMedia).values({ postId: post.id, photoId: rescued.id, position: 0 });
    await carryOutReclaim(plan);

    expect(await rowIds()).toContain(rescued.id);
    expect(fileUrls()).toContain(rescued.blobUrl);
    expect(fileUrls()).toContain(rescued.thumbUrl);
  });
});
