"use server";

import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { del } from "@vercel/blob";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { notifyPostPublished } from "@/lib/notifications";
import { parseLocationFields } from "@/lib/location";

// Always revalidates all four — a Save on an already-published post's
// title/body still needs "/" and "/posts/{id}" refreshed even though this
// particular submission's intent isn't "publish", so there's no cheap way
// to know from the call site alone whether the public paths can be
// skipped. revalidatePath is a lightweight cache-tag invalidation, so
// paying for a few unnecessary calls costs less than getting this wrong.
function revalidatePostPaths(id: string) {
  revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/posts/${id}`);
  // A location add/remove/edit changes what the map page renders.
  revalidatePath("/map");
}

// Triggered directly by the "New post" button (a <form> submit, never a
// bare GET link) — it's the thing that creates the row. Photos can only
// attach to a post that already exists (the upload path and the photos
// table's FK both need a real postId), so an empty draft has to exist
// before title, body, and photos can all live on one screen; a GET-visited
// "/admin/new" page would create a fresh orphan row on every reload or
// back-button visit instead of exactly once per click.
export async function createDraftPost() {
  await requireAuthor();

  const [post] = await db
    .insert(posts)
    .values({ title: "" })
    .returning({ id: posts.id });

  redirect(`/admin/posts/${post.id}/edit`);
}

const EMPTY_DRAFT_GRACE_MS = 3000;

async function isStillEmptyDraft(id: string): Promise<boolean> {
  const [post] = await db
    .select({ title: posts.title })
    .from(posts)
    .where(eq(posts.id, id));
  if (!post || post.title !== "") return false;

  const [anyPhoto] = await db
    .select({ id: photos.id })
    .from(photos)
    .where(eq(photos.postId, id))
    .limit(1);
  return !anyPhoto;
}

// Fire-and-forget cleanup called when the author leaves a draft's edit
// page (see components/DraftCleanupWatcher.tsx) — re-checks DB truth
// rather than trusting anything the client claims, since title only ever
// transitions "" -> non-empty (Save/Publish both require a non-empty
// title), never back, so title === "" here means Save was never once
// successfully clicked. A post with any photo is kept regardless of
// title, since a photo is real, deliberately-added content.
//
// A photo upload or a Save can still be in flight at the exact moment the
// author navigates away — "empty" is checked once, then again after a
// short grace period, so a same-second upload/save has time to land and
// flip the answer before this becomes final. This narrows the race rather
// than closing it outright (an upload slower than the grace period could
// still lose it), which is an acceptable trade for a fire-and-forget
// best-effort cleanup — saveOrPublishPost separately refuses to silently
// pretend success if this ever does win the race after all.
export async function deleteIfEmptyDraft(id: string) {
  await requireAuthor();

  if (!(await isStillEmptyDraft(id))) return;
  await new Promise((resolve) => setTimeout(resolve, EMPTY_DRAFT_GRACE_MS));
  if (!(await isStillEmptyDraft(id))) return;

  await db.delete(posts).where(eq(posts.id, id));
  revalidatePath("/admin");
}

// Atomically claims responsibility for this post's publish notification —
// a separate column/statement from publishedAt's own COALESCE update
// above/below, specifically so it doesn't need to change that update's
// shape to know "was this call the one that just published it." Only the
// caller whose UPDATE matches a row (notifiedAt was still null) sends;
// a concurrent double-click, or a later Save on an already-notified post,
// is a no-op here (003-subscriptions/plan.md §5 — same atomic
// check-and-claim shape as 002-replies/plan.md §5a's rate-limit fix).
async function claimNotificationAndSend(id: string) {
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
      await notifyPostPublished(id);
    } catch (error) {
      console.error(`Failed to send publish notifications for post ${id}:`, error);
    }
  }
}

export async function publishPost(id: string) {
  await requireAuthor();

  // ne(title, "") in the WHERE, not a separate read-then-write check —
  // a draft can only reach this button from the admin list (see
  // app/(authenticated)/admin/page.tsx, which hides it for an empty
  // title), but that's a display-layer guard a stale tab can bypass, so
  // the row itself has to refuse the update rather than trust the caller.
  //
  // COALESCE keeps an already-set publishedAt as-is — a stale tab or a
  // second click after publishing can't bump the timestamp and reorder the
  // timeline.
  await db
    .update(posts)
    .set({
      publishedAt: sql`coalesce(${posts.publishedAt}, now())`,
      updatedAt: new Date(),
    })
    .where(and(eq(posts.id, id), ne(posts.title, "")));

  await claimNotificationAndSend(id);

  revalidatePostPaths(id);
}

export interface SavePostState {
  error?: string;
  // What actually got saved, so the client can treat this as the new
  // "unsaved changes" baseline without a synchronizing effect — comparing
  // its own current field values against these on every render instead.
  savedTitle?: string;
  savedBody?: string;
}

// Handles both the Save and Publish buttons on the edit page, which share
// one <form> so that Publish always saves whatever title/body is currently
// typed (never just whatever was last explicitly Saved). Which button was
// clicked comes through as formData's "intent" field (set via each
// button's name/value), not a separate action per button — that keeps
// there to be exactly one useActionState/error to show, so a stale error
// from one button can't mask a later success from the other.
export async function saveOrPublishPost(
  id: string,
  _prevState: SavePostState,
  formData: FormData,
): Promise<SavePostState> {
  await requireAuthor();

  const title = formData.get("title");
  const rawBody = formData.get("body");
  const body = typeof rawBody === "string" ? rawBody : "";
  const publish = formData.get("intent") === "publish";
  const skipNotification = formData.get("skipNotification") === "1";
  if (typeof title !== "string" || title.trim().length === 0) {
    return { error: "Title is required." };
  }
  const trimmedTitle = title.trim();

  const locationResult = parseLocationFields({
    latitude: formData.get("latitude"),
    longitude: formData.get("longitude"),
    locationLabel: formData.get("locationLabel"),
  });
  if (!locationResult.ok) {
    return { error: locationResult.error };
  }
  const location = locationResult.location;

  const updated = await db
    .update(posts)
    .set({
      title: trimmedTitle,
      body,
      skipNotification,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      locationLabel: location?.locationLabel ?? null,
      // COALESCE: see publishPost — republishing (stale tab, double click)
      // must not reset an already-set publishedAt.
      ...(publish
        ? { publishedAt: sql`coalesce(${posts.publishedAt}, now())` }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id))
    .returning({ id: posts.id });

  // A fresh, still-empty-titled draft can be deleted out from under this
  // exact submission by deleteIfEmptyDraft (see its own comment) — an
  // UPDATE...WHERE matching zero rows doesn't throw, so without this check
  // the author would see "Saved" for content that was silently never
  // written anywhere.
  if (updated.length === 0) {
    return {
      error:
        "This draft no longer exists — it looks like it was cleaned up as empty. Start a new post to keep this content.",
    };
  }

  revalidatePostPaths(id);

  if (publish) {
    await claimNotificationAndSend(id);
    // Publish is the "I'm done" action — landing on the published post
    // itself is more useful than staying on the edit form, unlike Save
    // (which the author uses mid-edit and expects to stay put for).
    redirect(`/posts/${id}`);
  }

  return { savedTitle: trimmedTitle, savedBody: body };
}

export async function deletePost(id: string) {
  await requireAuthor();

  const postPhotos = await db
    .select({ blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl })
    .from(photos)
    .where(eq(photos.postId, id));

  // Post row delete cascades to Photo rows (schema FK) — Blob storage has
  // no such cascade, so each blob is removed explicitly in the same action.
  await db.delete(posts).where(eq(posts.id, id));

  // allSettled, not all: the DB row (source of truth) is already gone, so
  // one blob failing to delete (transient network error, already gone)
  // should orphan that blob — not throw past revalidate/redirect and leave
  // the admin looking at an error page for a delete that actually succeeded.
  const blobUrls = postPhotos.flatMap((photo) =>
    photo.thumbUrl ? [photo.blobUrl, photo.thumbUrl] : [photo.blobUrl],
  );
  const results = await Promise.allSettled(blobUrls.map((url) => del(url)));
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Failed to delete blob for removed post:", result.reason);
    }
  }

  revalidatePath("/admin");
  revalidatePath("/");
  redirect("/admin");
}
