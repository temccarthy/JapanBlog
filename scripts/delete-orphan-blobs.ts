// Finds blobs in Vercel Blob that no `photos` row points at and, with
// --delete, removes them. Dry run by default. The daily cron
// (lib/orphan-blob-sweep.ts) does the same with a 24-hour age floor and a
// size cap; this is the hand-run version, for a backlog the cron refuses
// to clear unattended or for seeing why orphans exist.
//
// Selection rules (lib/orphan-blobs.ts): blobs under an hour old are
// skipped, only upload-pipeline paths are eligible, and the DB is
// re-checked for the exact URLs right before deleting.
//
// Run with:
//   npx tsx scripts/delete-orphan-blobs.ts            # dry run, report only
//   npx tsx scripts/delete-orphan-blobs.ts --delete   # actually delete
import { existsSync } from "node:fs";
import type { StoredBlob } from "../lib/orphan-blobs";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const doDelete = process.argv.includes("--delete");
const MIN_AGE_MS = 60 * 60 * 1000;

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";
const sum = (xs: StoredBlob[]) => xs.reduce((n, b) => n + b.size, 0);

async function main() {
  // Imported after loading .env.local: lib/db reads DATABASE_URL on import.
  const { UPLOAD_PATH, selectOrphans } = await import("../lib/orphan-blobs");
  const { listAllBlobs, referencedBlobUrls, deleteUnreferenced } = await import(
    "../lib/orphan-blob-sweep"
  );
  const { db } = await import("../lib/db");
  const { posts } = await import("../lib/db/schema");

  const blobs = await listAllBlobs();
  const referenced = await referencedBlobUrls();
  const postIds = new Set((await db.select({ id: posts.id }).from(posts)).map((p) => p.id));
  const { unreferenced, tooNew, unknownShape, candidates } = selectOrphans(
    blobs,
    referenced,
    new Date(),
    MIN_AGE_MS,
  );

  console.log(`${blobs.length} blobs listed, ${referenced.size} URLs referenced by photos.`);
  console.log(`${unreferenced.length} unreferenced (${mb(sum(unreferenced))}).`);
  if (tooNew.length) console.log(`  skipped, under an hour old: ${tooNew.length}`);
  if (unknownShape.length) {
    console.log(`  skipped, not an upload path: ${unknownShape.length}`);
    for (const b of unknownShape) console.log(`    ${b.pathname}`);
  }
  console.log(`${candidates.length} candidates (${mb(sum(candidates))}).\n`);
  if (candidates.length === 0) return;

  // Diagnostics: patterns that point at how each orphan came to be.
  const jobs = new Map<string, { postId: string; full?: StoredBlob; thumb?: StoredBlob }>();
  for (const b of candidates) {
    const [, postId, jobId, thumb] = b.pathname.match(UPLOAD_PATH)!;
    const job = jobs.get(jobId) ?? { postId };
    if (thumb) job.thumb = b;
    else job.full = b;
    jobs.set(jobId, job);
  }
  const jobList = [...jobs.values()];
  console.log(`by upload job (${jobList.length} jobs):`);
  console.log(`  full + thumb both orphaned: ${jobList.filter((j) => j.full && j.thumb).length}`);
  console.log(`  full only:                  ${jobList.filter((j) => j.full && !j.thumb).length}`);
  console.log(`  thumb only:                 ${jobList.filter((j) => !j.full && j.thumb).length}`);
  console.log(`  post no longer exists:      ${jobList.filter((j) => !postIds.has(j.postId)).length}`);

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

  const deleted = await deleteUnreferenced(candidates.map((b) => b.url));
  if (deleted < candidates.length) {
    console.log(`\n${candidates.length - deleted} became referenced since listing; kept them.`);
  }
  console.log(`\nDone. Deleted ${deleted} blobs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
