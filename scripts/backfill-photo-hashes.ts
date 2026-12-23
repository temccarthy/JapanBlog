// One-off migration script (010-galleries/plan.md §3 step 2) — not
// imported by the app. Hashes every existing photos row's stored bytes
// (SHA-256) so upload-time dedup (lib/actions/media.ts's
// findPhotoByHash) has something to compare fresh uploads against. Any
// hash collision found among existing rows (the author reused the exact
// same file across two posts before dedup existed to catch it) is
// collapsed: every post_media row pointing at the later duplicate is
// repointed at the earlier photo, then the duplicate row + its blob(s)
// are deleted.
//
// Hashes the stored blobUrl's bytes, not the original pre-upload file —
// for these legacy rows the original bytes were never kept (the client
// re-encodes to JPEG before upload and only the re-encoded output is
// stored), so this is the best available proxy. It means a legacy photo
// won't dedup against a *fresh* re-upload of its original source file
// (that new upload's hash is of the original bytes, computed before
// re-encoding — see lib/media-session.ts) — an inherent limitation of there
// being no original bytes left to hash, not a bug in this script.
//
// Run with:
//   npx tsx scripts/backfill-photo-hashes.ts --dry-run
//   npx tsx scripts/backfill-photo-hashes.ts
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const dryRun = process.argv.includes("--dry-run");

async function hashUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  const bytes = await response.arrayBuffer();
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
}

async function main() {
  const { eq } = await import("drizzle-orm");
  const { del } = await import("@vercel/blob");
  const { db } = await import("../lib/db");
  const { photos, postMedia } = await import("../lib/db/schema");

  const allPhotos = await db
    .select()
    .from(photos)
    .orderBy(photos.id);

  console.log(`${allPhotos.length} photo row(s) found.${dryRun ? " (dry run)" : ""}`);

  const hashToPhotoId = new Map<string, string>();
  let hashed = 0;
  let collapsed = 0;

  for (const photo of allPhotos) {
    if (photo.contentHash) {
      hashToPhotoId.set(photo.contentHash, photo.id);
      continue;
    }
    // An external image (016-external-images) has no blob to hash. The DB's
    // photos_hash_iff_blob CHECK means it never has a hash either.
    if (!photo.blobUrl) continue;
    const blobUrl = photo.blobUrl;

    const hash = await hashUrl(blobUrl);
    const existingId = hashToPhotoId.get(hash);

    if (existingId && existingId !== photo.id) {
      collapsed++;
      console.log(
        `[collapse] photo ${photo.id} is byte-identical to ${existingId} — ` +
          `repointing its post_media rows and deleting it${dryRun ? " (dry run, no-op)" : ""}.`,
      );
      if (!dryRun) {
        await db
          .update(postMedia)
          .set({ photoId: existingId })
          .where(eq(postMedia.photoId, photo.id));
        await db.delete(photos).where(eq(photos.id, photo.id));
        const blobUrls = photo.thumbUrl
          ? [blobUrl, photo.thumbUrl]
          : [blobUrl];
        await Promise.allSettled(blobUrls.map((url) => del(url)));
      }
      continue;
    }

    hashed++;
    console.log(`[hash] photo ${photo.id}: ${hash}${dryRun ? " (dry run, no-op)" : ""}`);
    if (!dryRun) {
      await db.update(photos).set({ contentHash: hash }).where(eq(photos.id, photo.id));
    }
    hashToPhotoId.set(hash, photo.id);
  }

  console.log(`Done. ${hashed} hashed, ${collapsed} collapsed as duplicates.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
