// Read-only audit of Vercel Blob usage: total size, full vs thumbnail split,
// largest files, and orphans (blobs no photos row points at). Never writes
// or deletes anything.
//
// Run with:
//   npx tsx scripts/blob-usage.ts
import { existsSync } from "node:fs";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + " MB";

async function main() {
  const { list } = await import("@vercel/blob");
  const { db } = await import("../lib/db");
  const { photos } = await import("../lib/db/schema");

  const blobs: { url: string; pathname: string; size: number }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const total = blobs.reduce((n, b) => n + b.size, 0);
  console.log(`${blobs.length} blobs, ${mb(total)} total\n`);

  const isThumb = (b: { pathname: string }) => /-thumb[^/]*\.jpg$/.test(b.pathname);
  const thumbs = blobs.filter(isThumb);
  const fulls = blobs.filter((b) => !isThumb(b));
  const sum = (xs: { size: number }[]) => xs.reduce((n, b) => n + b.size, 0);
  console.log(
    `full:   ${fulls.length} files, ${mb(sum(fulls))}, avg ${mb(sum(fulls) / (fulls.length || 1))}`,
  );
  console.log(
    `thumbs: ${thumbs.length} files, ${mb(sum(thumbs))}, avg ${mb(sum(thumbs) / (thumbs.length || 1))}\n`,
  );

  const buckets = [
    ["< 0.5 MB", 0, 0.5],
    ["0.5-1 MB", 0.5, 1],
    ["1-2 MB", 1, 2],
    ["2-5 MB", 2, 5],
    ["> 5 MB", 5, Infinity],
  ] as const;
  console.log("full-size file distribution:");
  for (const [label, lo, hi] of buckets) {
    const inBucket = fulls.filter((b) => b.size / 1048576 >= lo && b.size / 1048576 < hi);
    console.log(`  ${label.padEnd(9)} ${String(inBucket.length).padStart(4)} files  ${mb(sum(inBucket))}`);
  }

  console.log("\nlargest 10:");
  for (const b of [...blobs].sort((a, b) => b.size - a.size).slice(0, 10)) {
    console.log(`  ${mb(b.size).padStart(8)}  ${b.pathname}`);
  }

  const rows = await db.select({ blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl }).from(photos);
  const referenced = new Set<string>();
  for (const r of rows) {
    if (r.blobUrl) referenced.add(r.blobUrl);
    if (r.thumbUrl) referenced.add(r.thumbUrl);
  }
  const orphans = blobs.filter((b) => !referenced.has(b.url));
  console.log(`\norphans (in Blob, not in photos table): ${orphans.length} files, ${mb(sum(orphans))}`);
  for (const b of orphans.slice(0, 10)) console.log(`  ${mb(b.size).padStart(8)}  ${b.pathname}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
