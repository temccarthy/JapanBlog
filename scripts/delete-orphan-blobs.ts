// Finds blobs in Vercel Blob that no `photos` row points at (blob_url or
// thumb_url) and, with --delete, removes them. Dry run by default.
//
// The `photos` table is the only place blob URLs are stored: no other
// column holds one, and post/comment bodies never embed them.
//
// Safety:
// - Blobs uploaded in the last hour are skipped. An upload lands in Blob
//   before insertPhoto writes its row, so a fresh unreferenced blob may
//   just be an upload that hasn't saved yet.
// - Only pathnames that match MediaManager's upload pattern
//   (<postId>/<uuid>[-thumb]-<suffix>.jpg) are eligible. Anything else is
//   reported and left alone.
// - The DB is re-checked for the exact candidate URLs right before
//   deleting.
//
// Run with:
//   npx tsx scripts/delete-orphan-blobs.ts            # dry run, report only
//   npx tsx scripts/delete-orphan-blobs.ts --delete   # actually delete
import { existsSync } from "node:fs";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const doDelete = process.argv.includes("--delete");
const MIN_AGE_MS = 60 * 60 * 1000;
const UPLOAD_PATH = /^([A-Za-z0-9]{8})\/([0-9a-f-]{36})(-thumb)?-[A-Za-z0-9]+\.jpg$/;

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";

type Blob = { url: string; pathname: string; size: number; uploadedAt: Date };

async function main() {
  const { list, del } = await import("@vercel/blob");
  const { inArray, or } = await import("drizzle-orm");
  const { db } = await import("../lib/db");
  const { photos, posts } = await import("../lib/db/schema");

  // List first, then read the DB: a blob whose row is written in between
  // shows up as referenced, not orphaned.
  const blobs: Blob[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const rows = await db.select({ blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl }).from(photos);
  const referenced = new Set<string>();
  for (const r of rows) {
    if (r.blobUrl) referenced.add(r.blobUrl);
    if (r.thumbUrl) referenced.add(r.thumbUrl);
  }
  const postIds = new Set((await db.select({ id: posts.id }).from(posts)).map((p) => p.id));

  const now = Date.now();
  const unreferenced = blobs.filter((b) => !referenced.has(b.url));
  const tooNew = unreferenced.filter((b) => now - b.uploadedAt.getTime() < MIN_AGE_MS);
  const unknownShape = unreferenced.filter((b) => !UPLOAD_PATH.test(b.pathname));
  const candidates = unreferenced.filter(
    (b) => now - b.uploadedAt.getTime() >= MIN_AGE_MS && UPLOAD_PATH.test(b.pathname),
  );
  const sum = (xs: Blob[]) => xs.reduce((n, b) => n + b.size, 0);

  console.log(`${blobs.length} blobs listed, ${referenced.size} URLs referenced by photos.`);
  console.log(`${unreferenced.length} unreferenced (${mb(sum(unreferenced))}).`);
  if (tooNew.length) console.log(`  skipped, under an hour old: ${tooNew.length}`);
  if (unknownShape.length) {
    console.log(`  skipped, not an upload path: ${unknownShape.length}`);
    for (const b of unknownShape) console.log(`    ${b.pathname}`);
  }
  console.log(`${candidates.length} candidates (${mb(sum(candidates))}).\n`);

  // Diagnostics: patterns that point at how each orphan came to be.
  const jobs = new Map<string, { postId: string; full?: Blob; thumb?: Blob }>();
  for (const b of candidates) {
    const [, postId, jobId, thumb] = b.pathname.match(UPLOAD_PATH)!;
    const job = jobs.get(jobId) ?? { postId };
    if (thumb) job.thumb = b;
    else job.full = b;
    jobs.set(jobId, job);
  }
  const jobList = [...jobs.values()];
  const pairs = jobList.filter((j) => j.full && j.thumb).length;
  const fullOnly = jobList.filter((j) => j.full && !j.thumb).length;
  const thumbOnly = jobList.filter((j) => !j.full && j.thumb).length;
  const postGone = jobList.filter((j) => !postIds.has(j.postId)).length;

  console.log(`by upload job (${jobList.length} jobs):`);
  console.log(`  full + thumb both orphaned: ${pairs}`);
  console.log(`  full only:                  ${fullOnly}`);
  console.log(`  thumb only:                 ${thumbOnly}`);
  console.log(`  post no longer exists:      ${postGone}`);

  const byPost = new Map<string, number>();
  for (const j of jobList) byPost.set(j.postId, (byPost.get(j.postId) ?? 0) + 1);
  console.log(`\nby post (jobs):`);
  for (const [postId, n] of [...byPost].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${postId}  ${String(n).padStart(3)}${postIds.has(postId) ? "" : "  (post deleted)"}`);
  }

  const byDay = new Map<string, number>();
  for (const b of candidates) {
    const day = b.uploadedAt.toISOString().slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  console.log(`\nby upload day (files):`);
  for (const [day, n] of [...byDay].sort()) console.log(`  ${day}  ${n}`);

  if (!doDelete) {
    console.log(`\nDry run. Re-run with --delete to remove the ${candidates.length} candidates.`);
    return;
  }

  // Re-check right before deleting, in case a row landed since the first read.
  const urls = candidates.map((b) => b.url);
  const nowReferenced = new Set<string>();
  for (let i = 0; i < urls.length; i += 200) {
    const chunk = urls.slice(i, i + 200);
    const hits = await db
      .select({ blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl })
      .from(photos)
      .where(or(inArray(photos.blobUrl, chunk), inArray(photos.thumbUrl, chunk)));
    for (const h of hits) {
      if (h.blobUrl) nowReferenced.add(h.blobUrl);
      if (h.thumbUrl) nowReferenced.add(h.thumbUrl);
    }
  }
  const toDelete = urls.filter((u) => !nowReferenced.has(u));
  if (nowReferenced.size) console.log(`\n${nowReferenced.size} became referenced since listing; keeping them.`);

  let deleted = 0;
  for (let i = 0; i < toDelete.length; i += 100) {
    const chunk = toDelete.slice(i, i + 100);
    await del(chunk);
    deleted += chunk.length;
    console.log(`deleted ${deleted}/${toDelete.length}`);
  }
  console.log(`\nDone. Deleted ${deleted} blobs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
