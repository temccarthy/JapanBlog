"use server";

import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, rawSql } from "@/lib/db";
import { postMedia, posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { notifyPostPublished, notifyGalleryPublished } from "@/lib/notifications";
import { parseLocationList } from "@/lib/location";
import { derefPhotos, derefVideos } from "@/lib/actions/media-refs";

// Shared core behind lib/actions/posts.ts and lib/actions/galleries.ts —
// a Gallery is a `posts` row like any other (kind: "gallery"), and every
// piece of this logic (draft creation, save/publish, the notification
// claim, deletion) is identical either way except for which admin route to
// redirect into, which public URL to build, and which notification email
// to send (010-galleries/plan.md §5). Kept as one implementation per that
// plan's — and spec §6's — call to reuse rather than duplicate.
export type ContentKind = "post" | "gallery";

// One edit route for both kinds — it branches display (relabeled fields,
// no Location section for a gallery), not structure (010-galleries/
// plan.md §6).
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
function revalidateContentPaths(id: string, kind: ContentKind) {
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

// Triggered directly by the "New post"/"New gallery" button (a <form>
// submit, never a bare GET link) — it's the thing that creates the row.
// Photos can only attach to a post/gallery that already exists (the
// upload path and post_media's FK both need a real id), so an empty
// draft has to exist before title, body, and photos can all live on one
// screen; a GET-visited "new" page would create a fresh orphan row on
// every reload or back-button visit instead of exactly once per click.
export async function createDraftContent(kind: ContentKind) {
  await requireAuthor();

  const [row] = await db
    .insert(posts)
    .values({ title: "", kind })
    .returning({ id: posts.id });

  redirect(editPath(row.id));
}

const EMPTY_DRAFT_GRACE_MS = 3000;

async function isStillEmptyDraft(id: string): Promise<boolean> {
  const [row] = await db
    .select({ title: posts.title })
    .from(posts)
    .where(eq(posts.id, id));
  if (!row || row.title !== "") return false;

  const [anyMedia] = await db
    .select({ id: postMedia.id })
    .from(postMedia)
    .where(eq(postMedia.postId, id))
    .limit(1);
  return !anyMedia;
}

// Fire-and-forget cleanup called when the author leaves a draft's edit
// page (see components/DraftCleanupWatcher.tsx) — re-checks DB truth
// rather than trusting anything the client claims, since title only ever
// transitions "" -> non-empty (Save/Publish both require a non-empty
// title), never back, so title === "" here means Save was never once
// successfully clicked. A draft with any media (photo or pasted video) is
// kept regardless of title, since either is real, deliberately-added
// content (012-video-support/plan.md §3). Kind-agnostic
// by construction — nothing about "empty" differs between a post and a
// gallery draft.
//
// A photo upload or a Save can still be in flight at the exact moment the
// author navigates away — "empty" is checked once, then again after a
// short grace period, so a same-second upload/save has time to land and
// flip the answer before this becomes final. This narrows the race rather
// than closing it outright (an upload slower than the grace period could
// still lose it), which is an acceptable trade for a fire-and-forget
// best-effort cleanup — saveOrPublishContent separately refuses to
// silently pretend success if this ever does win the race after all.
export async function deleteIfEmptyDraft(id: string) {
  await requireAuthor();

  if (!(await isStillEmptyDraft(id))) return;
  await new Promise((resolve) => setTimeout(resolve, EMPTY_DRAFT_GRACE_MS));
  if (!(await isStillEmptyDraft(id))) return;

  await db.delete(posts).where(eq(posts.id, id));
  revalidatePath("/admin");
}

// Atomically claims responsibility for this item's publish notification —
// a separate column/statement from publishedAt's own COALESCE update
// elsewhere, specifically so it doesn't need to change that update's
// shape to know "was this call the one that just published it." Only the
// caller whose UPDATE matches a row (notifiedAt was still null) sends;
// a concurrent double-click, or a later Save on an already-notified item,
// is a no-op here (003-subscriptions/plan.md §5 — same atomic
// check-and-claim shape as 002-replies/plan.md §5a's rate-limit fix).
async function claimNotificationAndSend(id: string, kind: ContentKind) {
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

export async function publishContent(kind: ContentKind, id: string) {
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
      publishedAt: sql`coalesce(${posts.publishedAt}, ${posts.originalPublishedAt}, now())`,
      updatedAt: new Date(),
    })
    .where(and(eq(posts.id, id), ne(posts.title, "")));

  await claimNotificationAndSend(id, kind);

  revalidateContentPaths(id, kind);
}

// Takes a published item back to a draft: readers get a 404 for it until it's
// published again. notifiedAt is deliberately left set, so publishing it a
// second time never re-emails subscribers (and restores its original date), and the subscriber email that
// already went out can't be recalled either way.
export async function unpublishContent(kind: ContentKind, id: string) {
  await requireAuthor();

  await db
    .update(posts)
    .set({
      // Remember the original date (first unpublish wins) so republishing
      // restores it. SET's right-hand side sees the row's old values.
      originalPublishedAt: sql`coalesce(${posts.originalPublishedAt}, ${posts.publishedAt})`,
      publishedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidateContentPaths(id, kind);
}

export interface SaveContentState {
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
//
// Location fields need no kind branch: a gallery's edit form simply never
// renders LocationPicker or emits latitude/longitude/locationLabel hidden
// fields, so parseLocationList sees empty arrays and resolves to
// `locations: []` the same way it already does for any post with no
// locations attached — the exact same code path either way.
export async function saveOrPublishContent(
  kind: ContentKind,
  id: string,
  _prevState: SaveContentState,
  formData: FormData,
): Promise<SaveContentState> {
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

  const locationResult = parseLocationList({
    latitudes: formData.getAll("latitude"),
    longitudes: formData.getAll("longitude"),
    locationLabels: formData.getAll("locationLabel"),
  });
  if (!locationResult.ok) {
    return { error: locationResult.error };
  }
  const { locations } = locationResult;

  const updated = await db
    .update(posts)
    .set({
      title: trimmedTitle,
      body,
      skipNotification,
      // COALESCE: see publishContent — republishing (stale tab, double
      // click) must not reset an already-set publishedAt.
      ...(publish
        ? { publishedAt: sql`coalesce(${posts.publishedAt}, ${posts.originalPublishedAt}, now())` }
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

  // Replace-all rather than diffing: the form submits the complete,
  // ordered list every time, so there's no partial-update case to guard
  // against (011-multiple-post-locations/plan.md §4). Runs as one
  // transaction so the post is never briefly location-less mid-save.
  await rawSql.transaction([
    rawSql`DELETE FROM post_locations WHERE post_id = ${id}`,
    ...locations.map(
      (location, index) =>
        rawSql`
          INSERT INTO post_locations (post_id, latitude, longitude, location_label, position)
          VALUES (${id}, ${location.latitude}, ${location.longitude}, ${location.locationLabel}, ${index})
        `,
    ),
  ]);

  revalidateContentPaths(id, kind);

  if (publish) {
    await claimNotificationAndSend(id, kind);
    // Publish is the "I'm done" action — landing on the published item
    // itself is more useful than staying on the edit form, unlike Save
    // (which the author uses mid-edit and expects to stay put for).
    redirect(publicPath(kind, id));
  }

  return { savedTitle: trimmedTitle, savedBody: body };
}

export async function deleteContent(kind: ContentKind, id: string) {
  await requireAuthor();

  const referencedMedia = await db
    .select({ photoId: postMedia.photoId, videoId: postMedia.videoId })
    .from(postMedia)
    .where(eq(postMedia.postId, id));

  // Row delete cascades to its post_media rows (schema FK) — the
  // underlying Photo/Video rows (and Photo blobs) are only actually
  // removed if nothing else still references them (derefPhotos/
  // derefVideos, 010-galleries/plan.md §4, 012-video-support/plan.md §3),
  // since the same photo/video can be shared by other posts/galleries.
  await db.delete(posts).where(eq(posts.id, id));
  await derefPhotos(
    referencedMedia.flatMap((m) => (m.photoId ? [m.photoId] : [])),
  );
  await derefVideos(
    referencedMedia.flatMap((m) => (m.videoId ? [m.videoId] : [])),
  );

  revalidatePath("/admin");
  revalidatePath(listPath(kind));
  redirect("/admin");
}
