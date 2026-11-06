import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, rawSql } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { notifyPostPublished, notifyGalleryPublished } from "@/lib/notifications";
import type { ContentKind } from "@/lib/actions/content";

// Publishing core, shared by a Publish click (lib/actions/content.ts) and the
// scheduled-publish route. Deliberately a plain module, not "use server":
// every export of a "use server" file is a callable endpoint, and
// publishDueContent has no author check of its own (013-scheduled-posts/
// plan.md §3). Never re-export anything from here through a "use server" file.

function editPath(id: string) {
  return `/admin/posts/${id}/edit`;
}

function publicPath(kind: ContentKind, id: string) {
  return kind === "gallery" ? `/galleries/${id}` : `/posts/${id}`;
}

function listPath(kind: ContentKind) {
  return kind === "gallery" ? "/galleries" : "/";
}

// Always revalidates every path in the set — a Save on an already-
// published item's title/body still needs the list and detail pages
// refreshed even though this particular submission's intent isn't
// "publish", so there's no cheap way to know from the call site alone
// whether the public paths can be skipped. revalidatePath is a
// lightweight cache-tag invalidation, so paying for a few unnecessary
// calls costs less than getting this wrong.
export function revalidateContentPaths(id: string, kind: ContentKind) {
  revalidatePath(editPath(id));
  revalidatePath("/admin");
  revalidatePath(listPath(kind));
  revalidatePath(publicPath(kind, id));
  // A location add/remove/edit changes what the map page renders — a
  // gallery never has a location (plan §1a), so there's nothing to
  // invalidate there for one.
  if (kind === "post") {
    revalidatePath("/map");
  }
}

// Atomically claims responsibility for this item's publish notification —
// a separate column/statement from publishedAt's own COALESCE update
// elsewhere, specifically so it doesn't need to change that update's
// shape to know "was this call the one that just published it." Only the
// caller whose UPDATE matches a row (notifiedAt was still null) sends;
// a concurrent double-click, or a later Save on an already-notified item,
// is a no-op here (003-subscriptions/plan.md §5 — same atomic
// check-and-claim shape as 002-replies/plan.md §5a's rate-limit fix).
export async function claimNotificationAndSend(id: string, kind: ContentKind) {
  const [claimed] = await db
    .update(posts)
    .set({ notifiedAt: new Date() })
    .where(
      and(
        eq(posts.id, id),
        isNotNull(posts.publishedAt),
        isNull(posts.notifiedAt),
      ),
    )
    .returning({ id: posts.id, skipNotification: posts.skipNotification });

  if (claimed && !claimed.skipNotification) {
    // Publishing itself must succeed regardless of whether notifying
    // subscribers does — this is best-effort side work riding along on
    // the publish, not the thing the author is actually here to do. The
    // claim above already happened (notifiedAt is set), so this can't
    // retry-storm subscribers even if it's fixed and re-triggered some
    // other way; a failure here is only ever a missed notification, never
    // a duplicate one.
    try {
      if (kind === "gallery") {
        await notifyGalleryPublished(id);
      } else {
        await notifyPostPublished(id);
      }
    } catch (error) {
      console.error(`Failed to send publish notifications for ${kind} ${id}:`, error);
    }
  }
}

// Publishes every scheduled draft whose time has come. The route's secret is
// the gate, so there is no requireAuthor() here (013-scheduled-posts/plan.md
// §3). One statement: concurrent runs serialize on the row lock and the loser's
// WHERE no longer matches, so a retried or duplicate timer publishes nothing.
// The comparison uses the database's clock, so nothing goes out early.
// original_published_at is cleared because the scheduled time wins over a
// restored original date (013-scheduled-posts/spec.md); left set, a later
// unpublish + manual Publish would restore the stale date.
export async function publishDueContent(): Promise<{ published: number }> {
  const rows = (await rawSql`
    UPDATE posts
    SET published_at = scheduled_at, scheduled_at = NULL,
        original_published_at = NULL, updated_at = now()
    WHERE scheduled_at <= now() AND published_at IS NULL AND title <> ''
    RETURNING id, kind
  `) as { id: string; kind: ContentKind }[];

  for (const { id, kind } of rows) {
    // Per item, so one failure can't strand the rest.
    try {
      await claimNotificationAndSend(id, kind);
      revalidateContentPaths(id, kind);
    } catch (error) {
      console.error(`Failed to finish publishing ${kind} ${id}:`, error);
    }
  }

  return { published: rows.length };
}
