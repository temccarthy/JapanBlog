// Lists uploaded photos that no post or gallery uses, and files in Vercel
// Blob that no `photos` row points at; with --delete, removes both. Dry run
// by default. The daily cron (reclaim in lib/stored-media.ts) does the same
// with a 24-hour age floor and a size cap; this is the hand-run version, for
// a backlog the cron refuses to clear unattended or for seeing what it would
// delete and why.
//
// Selection rules (lib/orphan-blobs.ts): unused photos must be a day old,
// unreferenced files an hour; only upload-pipeline paths are eligible, and
// the DB is re-checked right before deleting.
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
const ORPHAN_MIN_AGE_MS = 60 * 60 * 1000;

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";
const sum = (xs: StoredBlob[]) => xs.reduce((n, b) => n + b.size, 0);

async function main() {
  // Imported after loading .env.local: lib/db reads DATABASE_URL on import.
  const { UPLOAD_PATH } = await import("../lib/orphan-blobs");
  const { planReclaim, carryOutReclaim } = await import("../lib/stored-media");
  const { db } = await import("../lib/db");
  const { posts } = await import("../lib/db/schema");

  const plan = await planReclaim(new Date(), { orphanMinAgeMs: ORPHAN_MIN_AGE_MS });
  const { blobs, unused, orphans } = plan;
  const { unreferenced, tooNew, unknownShape, candidates } = orphans;
  const postIds = new Set((await db.select({ id: posts.id }).from(posts)).map((p) => p.id));

  console.log(`${blobs.length} blobs listed, ${plan.referencedCount} URLs referenced by photos.`);
  if (plan.refusal) console.log(`The daily cleanup would refuse this: ${plan.refusal}`);

  console.log(
    `\n${unused.length} unused photos, a day old or more (${mb(sum(unused.flatMap((p) => p.files)))}).`,
  );
  for (const photo of unused) {
    const day = photo.files[0].uploadedAt.toISOString().slice(0, 10);
    console.log(`  ${photo.id}  uploaded ${day}  ${mb(sum(photo.files))}`);
    for (const file of photo.files) console.log(`    ${file.url}`);
  }

  console.log(`\n${unreferenced.length} unreferenced files (${mb(sum(unreferenced))}).`);
  if (tooNew.length) console.log(`  skipped, under an hour old: ${tooNew.length}`);
  if (unknownShape.length) {
    console.log(`  skipped, not an upload path: ${unknownShape.length}`);
    for (const b of unknownShape) console.log(`    ${b.pathname}`);
  }
  console.log(`${candidates.length} candidates (${mb(sum(candidates))}).\n`);
  if (candidates.length > 0) describeOrphans(candidates, postIds, UPLOAD_PATH);
  if (candidates.length === 0 && unused.length === 0) return;

  if (!doDelete) {
    console.log(
      `\nDry run. Re-run with --delete to remove the ${unused.length} unused photos and ${candidates.length} files.`,
    );
    return;
  }

  const deleted = await carryOutReclaim(plan);
  if (deleted.photos < unused.length) {
    console.log(`\n${unused.length - deleted.photos} photos are used again since listing; kept them.`);
  }
  console.log(`\nDone. Deleted ${deleted.photos} unused photos and ${deleted.files} files in all.`);
}

// Patterns that point at how each unreferenced file came to be.
function describeOrphans(candidates: StoredBlob[], postIds: Set<string>, uploadPath: RegExp) {
  const jobs = new Map<string, { postId: string; full?: StoredBlob; thumb?: StoredBlob }>();
  for (const b of candidates) {
    const [, postId, jobId, thumb] = b.pathname.match(uploadPath)!;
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
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
