"use server";

import { and, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, rawSql } from "@/lib/db";
import { postMedia, posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { claimNotificationAndSend, revalidateContentPaths } from "@/lib/publishing";
import { parseLocationList } from "@/lib/location";
import { parseScheduledAt } from "@/lib/schedule-time";
import { armPublishTimer, MAX_ARM_AHEAD_MS } from "@/lib/schedule-timer";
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
      // Publishing now overrides any pending schedule
      // (013-scheduled-posts/plan.md §2).
      scheduledAt: null,
      updatedAt: new Date(),
    })
    .where(and(eq(posts.id, id), ne(posts.title, "")));

  await claimNotificationAndSend(id, kind);

  revalidateContentPaths(id, kind);
}

// Sets the draft's schedule and arms its timer; shared by the edit form's
// "schedule" intent and scheduleContent (013-scheduled-posts/plan.md §7).
// The title guard lives in the WHERE for the same reason as in publishContent.
async function applySchedule(
  kind: ContentKind,
  id: string,
  at: Date,
): Promise<{ error?: string }> {
  const [before] = await db
    .select({ scheduledAt: posts.scheduledAt })
    .from(posts)
    .where(eq(posts.id, id));

  const updated = await db
    .update(posts)
    .set({ scheduledAt: at, updatedAt: new Date() })
    .where(
      and(eq(posts.id, id), isNull(posts.publishedAt), ne(posts.title, "")),
    )
    .returning({ id: posts.id });

  if (updated.length === 0) {
    if (!before) return { error: "This draft no longer exists." };
    const [row] = await db
      .select({ publishedAt: posts.publishedAt })
      .from(posts)
      .where(eq(posts.id, id));
    if (row?.publishedAt) {
      return { error: "This was already published, so it can't be scheduled." };
    }
    return { error: "Add a title before scheduling." };
  }

  // Beyond QStash's delay limit the daily sweep arms it later
  // (schedule-timer.ts), so there's nothing to arm yet.
  if (at.getTime() - Date.now() <= MAX_ARM_AHEAD_MS) {
    try {
      await armPublishTimer(at);
    } catch (error) {
      console.error(`Failed to arm publish timer for ${kind} ${id}:`, error);
      // A schedule with no timer would quietly wait for the daily sweep, and
      // the author is right here to retry, so undo it. Back to the earlier
      // schedule rather than none: its timer is likely still armed, and past
      // MAX_ARM_AHEAD_MS the daily sweep covers it. Only while it's still an
      // unpublished draft, so a publish that slipped in isn't touched.
      await db
        .update(posts)
        .set({ scheduledAt: before?.scheduledAt ?? null, updatedAt: new Date() })
        .where(and(eq(posts.id, id), isNull(posts.publishedAt)));
      revalidateContentPaths(id, kind);
      return {
        error: before?.scheduledAt
          ? "Couldn't schedule this. Your draft is saved and the earlier schedule is unchanged, try again."
          : "Couldn't schedule this. Your draft is saved, try again.",
      };
    }
  }

  revalidateContentPaths(id, kind);
  return {};
}

// For the admin list: schedules the draft as last saved.
export async function scheduleContent(
  kind: ContentKind,
  id: string,
  formData: FormData,
): Promise<{ error?: string }> {
  await requireAuthor();

  const parsed = parseScheduledAt(formData.get("scheduledAt"), new Date());
  if (!parsed.ok) return { error: parsed.error };

  return applySchedule(kind, id, parsed.at);
}

export async function cancelSchedule(kind: ContentKind, id: string) {
  await requireAuthor();

  await db
    .update(posts)
    .set({ scheduledAt: null, updatedAt: new Date() })
    .where(and(eq(posts.id, id), isNull(posts.publishedAt)));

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
      // A draft can't stay pinned, and republishing shouldn't quietly re-pin.
      pinnedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidateContentPaths(id, kind);
}

// Pins a published gallery to the top of the Galleries tab, or unpins it
// (014-pinned-galleries/plan.md §3). The WHERE only matches published
// galleries, so a draft or a post can't be pinned by a hand-crafted call.
export async function setGalleryPinned(id: string, pinned: boolean) {
  await requireAuthor();

  await db
    .update(posts)
    .set({ pinnedAt: pinned ? new Date() : null })
    .where(and(eq(posts.id, id), eq(posts.kind, "gallery"), isNotNull(posts.publishedAt)));

  revalidateContentPaths(id, "gallery");
}

export interface SaveContentState {
  error?: string;
  // What actually got saved, so the client can treat this as the new
  // "unsaved changes" baseline without a synchronizing effect — comparing
  // its own current field values against these on every render instead.
  savedTitle?: string;
  savedBody?: string;
  // The revision this save produced, which the tab's next save must send
  // back (015-edit-conflicts/plan.md §2).
  savedRevision?: number;
  // Set when the save was refused because the row changed since this tab
  // loaded it. Nothing was written.
  conflict?: boolean;
}

function conflictState(kind: ContentKind): SaveContentState {
  return {
    conflict: true,
    error: `This ${kind} was changed on another device, so this change wasn't saved. Copy anything you want to keep, then load the latest version.`,
  };
}

// Polled by the edit page when it comes back into view, so a tab left open
// on another device can pick up newer writing before it ever tries to save
// over it (015-edit-conflicts/plan.md §3). Null when the row is gone.
export async function getContentRevision(id: string): Promise<number | null> {
  await requireAuthor();

  const [row] = await db
    .select({ revision: posts.revision })
    .from(posts)
    .where(eq(posts.id, id));
  return row?.revision ?? null;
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
  const intent = formData.get("intent");
  const publish = intent === "publish";
  const schedule = intent === "schedule";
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

  // A tab opened before revisions existed sends none; treat it as stale
  // rather than letting it write blind.
  const rawRevision = formData.get("revision");
  const expectedRevision = typeof rawRevision === "string" ? Number(rawRevision) : NaN;
  if (!Number.isInteger(expectedRevision)) return conflictState(kind);

  // Before any write, so a bad time saves nothing.
  let scheduleAt: Date | null = null;
  if (schedule) {
    const parsed = parseScheduledAt(formData.get("scheduledAt"), new Date());
    if (!parsed.ok) return { error: parsed.error };
    scheduleAt = parsed.at;
  }

  const updated = await db
    .update(posts)
    .set({
      title: trimmedTitle,
      body,
      skipNotification,
      // COALESCE: see publishContent — republishing (stale tab, double
      // click) must not reset an already-set publishedAt.
      ...(publish
        ? {
            publishedAt: sql`coalesce(${posts.publishedAt}, ${posts.originalPublishedAt}, now())`,
            scheduledAt: null,
          }
        : {}),
      updatedAt: new Date(),
      revision: sql`${posts.revision} + 1`,
    })
    // The revision match is the conflict gate, in the UPDATE itself rather
    // than a separate read, so two saves racing from the same revision
    // can't both win: whichever lands second matches zero rows.
    .where(and(eq(posts.id, id), eq(posts.revision, expectedRevision)))
    .returning({ id: posts.id, revision: posts.revision });

  // A fresh, still-empty-titled draft can be deleted out from under this
  // exact submission by deleteIfEmptyDraft (see its own comment) — an
  // UPDATE...WHERE matching zero rows doesn't throw, so without this check
  // the author would see "Saved" for content that was silently never
  // written anywhere.
  if (updated.length === 0) {
    const [stillThere] = await db
      .select({ id: posts.id })
      .from(posts)
      .where(eq(posts.id, id));
    if (stillThere) return conflictState(kind);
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

  if (scheduleAt) {
    const scheduled = await applySchedule(kind, id, scheduleAt);
    // The form itself did save, so report what was saved alongside the error.
    if (scheduled.error) {
      return {
        error: scheduled.error,
        savedTitle: trimmedTitle,
        savedBody: body,
        savedRevision: updated[0].revision,
      };
    }
    // Lands on the author-only preview, which confirms the schedule.
    redirect(publicPath(kind, id));
  }

  return { savedTitle: trimmedTitle, savedBody: body, savedRevision: updated[0].revision };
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
