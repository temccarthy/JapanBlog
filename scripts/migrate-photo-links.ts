// One-off migration (UX review finding A6) — not imported by the app.
// Rewrites every positional photo link in a post body, `[caption](photo:3)`,
// into an id-based one, `[caption](photo:<post_media id>)`, using the post's
// CURRENT media order, so reordering or removing media afterwards can no
// longer silently re-point a link. Links whose number doesn't resolve (a
// typo, or already broken by an earlier reorder) are left as they are and
// reported. Safe to re-run: id-based links don't match the numeric pattern.
//
// The app understands both forms, so deploy that first, then run this.
//
// Run with:
//   npx tsx scripts/migrate-photo-links.ts --dry-run
//   npx tsx scripts/migrate-photo-links.ts
import { existsSync } from "node:fs";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const dryRun = process.argv.includes("--dry-run");
// Only touches `(photo:<digits>)` link/image targets.
const NUMERIC_LINK = /\(photo:(\d+)\)/g;

async function main() {
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../lib/db");
  const { posts } = await import("../lib/db/schema");
  const { getPostMedia } = await import("../lib/posts");

  const rows = await db.select({ id: posts.id, title: posts.title, body: posts.body }).from(posts);
  console.log(`${rows.length} post/gallery row(s) found.${dryRun ? " (dry run)" : ""}`);

  let changed = 0;
  let unresolved = 0;

  for (const row of rows) {
    if (!NUMERIC_LINK.test(row.body)) continue;
    NUMERIC_LINK.lastIndex = 0;

    const media = await getPostMedia(row.id);
    let missing = 0;
    const body = row.body.replace(NUMERIC_LINK, (whole, n: string) => {
      const item = media[Number(n) - 1];
      if (!item) {
        missing++;
        return whole;
      }
      return `(photo:${item.id})`;
    });

    unresolved += missing;
    if (body === row.body) continue;
    changed++;
    console.log(
      `${row.id} "${row.title}": rewrote links${missing ? `, ${missing} unresolved left as-is` : ""}`,
    );
    if (!dryRun) {
      await db.update(posts).set({ body }).where(eq(posts.id, row.id));
    }
  }

  console.log(`Done. ${changed} body/bodies rewritten, ${unresolved} unresolved link(s).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
