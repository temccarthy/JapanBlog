import { and, asc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, rawSql } from "@/lib/db";
import { postLocations, posts } from "@/lib/db/schema";
import { sendNewPostEmails } from "@/lib/send-content-emails";
import { parseLocationList, type ParsedLocation } from "@/lib/location";
import { armPublishTimer, MAX_ARM_AHEAD_MS } from "@/lib/schedule-timer";
import { deletePostWithMedia } from "@/lib/media-attachments";
import {
  editPath,
  listPath,
  publicPath,
  toContentKind,
  type ContentKind,
  type SaveContentState,
} from "@/lib/content-kind";
import { parseScheduledAt } from "@/lib/schedule-time";

// Content lifecycle core: draft, publish, schedule, unpublish, pin, save,
// delete, and the scheduled-publish sweep, for posts and galleries alike.
// Shared by lib/actions/content.ts (the Server Actions, each of which does
// requireAuthor() first) and the cron routes.
//
// Deliberately a plain module, not "use server": every export of a "use
// server" file is a callable endpoint, and publishDueContent has no author
// check of its own (013-scheduled-posts/plan.md §3). Never re-export
// anything from here through a "use server" file.
//
// An item's kind always comes from its row (RETURNING kind), never from the
// caller, so no entry point can send a gallery's email for a post or the
// reverse. createDraft is the one function that takes a kind: it is what
// sets it.

// The one publish rule, used by publish, save's publish branch and
// publishDueContent's guard.
//
// COALESCE keeps an already-set publishedAt as-is — a stale tab or a
// second click after publishing can't bump the timestamp and reorder the
// timeline. It falls back to the original date when this was unpublished
// earlier (first unpublish wins, see unpublish), so republishing restores
// it. Publishing now overrides any pending schedule
// (013-scheduled-posts/plan.md §2).
function publishNowSet() {
  return {
    publishedAt: sql`coalesce(${posts.publishedAt}, ${posts.originalPublishedAt}, now())`,
    scheduledAt: null,
  };
}

// ne(title, "") goes in the WHERE, not a separate read-then-write check —
// a draft can only reach a Publish button from the admin list (see
// app/(authenticated)/admin/page.tsx, which hides it for an empty title),
// but that's a display-layer guard a stale tab can bypass, so the row
// itself has to refuse the update rather than trust the caller.
const publishable = ne(posts.title, "");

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

// Atomically claims responsibility for this item's publish notification —
// a separate column/statement from publishedAt's own COALESCE update
// elsewhere, specifically so it doesn't need to change that update's
// shape to know "was this call the one that just published it." Only the
// caller whose UPDATE matches a row (notifiedAt was still null) sends;
// a concurrent double-click, or a later Save on an already-notified item,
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
    .returning({
      id: posts.id,
      skipNotification: posts.skipNotification,
    });

  if (claimed && !claimed.skipNotification) {
    // Publishing itself must succeed regardless of whether notifying
    // subscribers does — this is best-effort side work riding along on
    // the publish, not the thing the author is actually here to do. The
    // claim above already happened (notifiedAt is set), so this can't
    // retry-storm subscribers even if it's fixed and re-triggered some
    // other way; a failure here is only ever a missed notification, never
    // a duplicate one.
    try {
      await sendNewPostEmails(id);
    } catch (error) {
      console.error(`Failed to send new-post emails for ${id}:`, error);
    }
  }
}

// Triggered directly by the "New post"/"New gallery" button (a <form>
// submit, never a bare GET link) — it's the thing that creates the row.
// Photos can only attach to a post/gallery that already exists (the
// upload path and post_media's FK both need a real id), so an empty
// draft has to exist before title, body, and photos can all live on one
// screen; a GET-visited "new" page would create a fresh orphan row on
// every reload or back-button visit instead of exactly once per click.
export async function createDraft(kind: ContentKind): Promise<never> {
  const [row] = await db
    .insert(posts)
    .values({ title: "", kind })
    .returning({ id: posts.id });

  redirect(editPath(row.id));
}

const EMPTY_DRAFT_GRACE_MS = 3000;

// Fire-and-forget cleanup called when the author leaves a draft's edit
// page (see components/DraftCleanupWatcher.tsx) — goes by DB truth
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
// author navigates away, so this waits a short grace period first. The check
// and the delete are then one step, so a title or photo saved at that moment
// is never lost — which takes two statements. A single DELETE could wait for
// a photo being attached, then judge "empty" from before the photo existed
// and delete both. The lock waits for that photo first, and the second
// statement, with its own fresh view (Read Committed), then sees it.
export async function deleteIfEmptyDraft(id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, EMPTY_DRAFT_GRACE_MS));

  const [, deleted] = await rawSql.transaction(
    [
      rawSql`SELECT id FROM posts WHERE id = ${id} AND title = '' FOR UPDATE`,
      rawSql`
        DELETE FROM posts
        WHERE id = ${id} AND title = ''
          AND NOT EXISTS (SELECT 1 FROM post_media WHERE post_id = ${id})
        RETURNING id
      `,
    ],
    { isolationLevel: "ReadCommitted" },
  );
  if (deleted.length > 0) revalidatePath("/admin");
}

export async function publish(id: string): Promise<void> {
  // The title guard (see `publishable`) and the COALESCE (see
  // publishNowSet) both live in this one statement. Zero rows means an
  // empty title or a deleted row: nothing changed, so there's nothing to
  // notify about or revalidate.
  const [published] = await db
    .update(posts)
    .set({ ...publishNowSet(), updatedAt: new Date() })
    .where(and(eq(posts.id, id), publishable))
    .returning({ kind: posts.kind });
  if (!published) return;

  await claimNotificationAndSend(id);

  revalidateContentPaths(id, toContentKind(published.kind));
}

// Sets the draft's schedule and arms its timer; shared by save's "schedule"
// intent and the admin list's schedule action (013-scheduled-posts/plan.md
// §7). The title guard lives in the WHERE for the same reason as in publish.
export async function schedule(id: string, at: Date): Promise<{ error?: string }> {
  const [before] = await db
    .select({ scheduledAt: posts.scheduledAt })
    .from(posts)
    .where(eq(posts.id, id));

  const [updated] = await db
    .update(posts)
    .set({ scheduledAt: at, updatedAt: new Date() })
    .where(and(eq(posts.id, id), isNull(posts.publishedAt), publishable))
    .returning({ kind: posts.kind });

  if (!updated) {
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
  const kind = toContentKind(updated.kind);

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

export async function cancelSchedule(id: string): Promise<void> {
  const [row] = await db
    .update(posts)
    .set({ scheduledAt: null, updatedAt: new Date() })
    .where(and(eq(posts.id, id), isNull(posts.publishedAt)))
    .returning({ kind: posts.kind });

  if (row) revalidateContentPaths(id, toContentKind(row.kind));
}

// Takes a published item back to a draft: readers get a 404 for it until it's
// published again. notifiedAt is deliberately left set, so publishing it a
// second time never re-emails subscribers (and restores its original date),
// and the subscriber email that already went out can't be recalled either way.
export async function unpublish(id: string): Promise<void> {
  const [row] = await db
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
    .where(eq(posts.id, id))
    .returning({ kind: posts.kind });

  if (row) revalidateContentPaths(id, toContentKind(row.kind));
}

// Pins a published gallery to the top of the Galleries tab, or unpins it
// (014-pinned-galleries/plan.md §3). The WHERE only matches published
// galleries, so a draft or a post can't be pinned by a hand-crafted call.
export async function setGalleryPinned(id: string, pinned: boolean): Promise<void> {
  const [row] = await db
    .update(posts)
    .set({ pinnedAt: pinned ? new Date() : null })
    .where(and(eq(posts.id, id), eq(posts.kind, "gallery"), isNotNull(posts.publishedAt)))
    .returning({ id: posts.id });

  if (row) revalidateContentPaths(id, "gallery");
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
export async function getRevision(id: string): Promise<number | null> {
  const [row] = await db
    .select({ revision: posts.revision })
    .from(posts)
    .where(eq(posts.id, id));
  return row?.revision ?? null;
}

// Whether these are exactly the item's stored places, in order.
async function holdsLocations(id: string, locations: ParsedLocation[]): Promise<boolean> {
  const stored = await db
    .select()
    .from(postLocations)
    .where(eq(postLocations.postId, id))
    .orderBy(asc(postLocations.position));
  return (
    stored.length === locations.length &&
    stored.every(
      (place, i) =>
        place.latitude === locations[i].latitude &&
        place.longitude === locations[i].longitude &&
        place.locationLabel === locations[i].locationLabel,
    )
  );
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
// has a location to emit latitude/longitude/locationLabel hidden
// fields, so parseLocationList sees empty arrays and resolves to
// `locations: []` the same way it already does for any post with no
// locations attached — the exact same code path either way.
export async function save(id: string, formData: FormData): Promise<SaveContentState> {
  const title = formData.get("title");
  const rawBody = formData.get("body");
  const body = typeof rawBody === "string" ? rawBody : "";
  const intent = formData.get("intent");
  const publishing = intent === "publish";
  const scheduling = intent === "schedule";
  const skipNotification = formData.get("skipNotification") === "1";
  if (typeof title !== "string" || title.trim().length === 0) {
    return { error: "Title is required." };
  }
  const trimmedTitle = title.trim();

  // A save leaves an unnamed location out and carries on; publishing without
  // a place the author put on the map would be a surprise. Before any write.
  if ((publishing || scheduling) && Number(formData.get("unnamedLocations")) > 0) {
    return { error: "Name or remove the unnamed location first." };
  }

  const locationResult = parseLocationList({
    latitudes: formData.getAll("latitude"),
    longitudes: formData.getAll("longitude"),
    locationLabels: formData.getAll("locationLabel"),
  });
  if (!locationResult.ok) {
    return { error: locationResult.error };
  }
  const { locations } = locationResult;
  const locationIds = formData
    .getAll("locationId")
    .filter((value): value is string => typeof value === "string");

  // A tab opened before revisions existed sends none; treat it as stale
  // rather than letting it write blind. The kind isn't known yet here (no
  // row read), so this reads it; the conflict message names it.
  const rawRevision = formData.get("revision");
  const expectedRevision = typeof rawRevision === "string" ? Number(rawRevision) : NaN;
  if (!Number.isInteger(expectedRevision)) {
    const [row] = await db
      .select({ kind: posts.kind })
      .from(posts)
      .where(eq(posts.id, id));
    return conflictState(toContentKind(row?.kind ?? "post"));
  }

  // Before any write, so a bad time saves nothing.
  let scheduleAt: Date | null = null;
  if (scheduling) {
    const parsed = parseScheduledAt(formData.get("scheduledAt"), new Date());
    if (!parsed.ok) return { error: parsed.error };
    scheduleAt = parsed.at;
  }

  let [updated] = await db
    .update(posts)
    .set({
      title: trimmedTitle,
      body,
      skipNotification,
      // COALESCE: see publishNowSet — republishing (stale tab, double
      // click) must not reset an already-set publishedAt.
      ...(publishing ? publishNowSet() : {}),
      updatedAt: new Date(),
      revision: sql`${posts.revision} + 1`,
    })
    // The revision match is the conflict gate, in the UPDATE itself rather
    // than a separate read, so two saves racing from the same revision
    // can't both win: whichever lands second matches zero rows.
    .where(and(eq(posts.id, id), eq(posts.revision, expectedRevision)))
    .returning({ id: posts.id, revision: posts.revision, kind: posts.kind });

  let repeated = false;
  // A fresh, still-empty-titled draft can be deleted out from under this
  // exact submission by deleteIfEmptyDraft (see its own comment) — an
  // UPDATE...WHERE matching zero rows doesn't throw, so without this check
  // the author would see "Saved" for content that was silently never
  // written anywhere.
  if (!updated) {
    const [stillThere] = await db
      .select({
        id: posts.id,
        kind: posts.kind,
        revision: posts.revision,
        title: posts.title,
        body: posts.body,
        skipNotification: posts.skipNotification,
      })
      .from(posts)
      .where(eq(posts.id, id));
    if (!stillThere) {
      return {
        error:
          "This draft no longer exists — it looks like it was cleaned up as empty. Start a new post to keep this content.",
      };
    }
    // A save that got here but whose reply was lost is sent again by its tab,
    // still with the old revision. One revision on, holding exactly what was
    // submitted, it is that save, so carry on as if it had just been stored
    // (026-offline-editing/plan.md §3). Places count: another device may have
    // changed only those. Never for Publish or Schedule, which the editor
    // doesn't repeat.
    const alreadyStored =
      !publishing &&
      !scheduling &&
      stillThere.revision === expectedRevision + 1 &&
      stillThere.title === trimmedTitle &&
      stillThere.body === body &&
      stillThere.skipNotification === skipNotification &&
      (await holdsLocations(id, locations));
    if (!alreadyStored) return conflictState(toContentKind(stillThere.kind));
    updated = stillThere;
    repeated = true;
  }
  const kind = toContentKind(updated.kind);

  // Replace-all rather than diffing: the form submits the complete,
  // ordered list every time, so there's no partial-update case to guard
  // against (011-multiple-post-locations/plan.md §4). Runs as one
  // transaction so the post is never briefly location-less mid-save.
  // A repeated save has nothing to write here: its places are already stored.
  if (!repeated) {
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
  }

  revalidateContentPaths(id, kind);

  if (publishing) {
    await claimNotificationAndSend(id);
    // Publish is the "I'm done" action — landing on the published item
    // itself is more useful than staying on the edit form, unlike Save
    // (which the author uses mid-edit and expects to stay put for).
    redirect(publicPath(kind, id));
  }

  const saved: SaveContentState = {
    savedTitle: trimmedTitle,
    savedBody: body,
    savedRevision: updated.revision,
    savedLocations: locations,
    savedLocationIds: locationIds,
  };

  if (scheduleAt) {
    const scheduled = await schedule(id, scheduleAt);
    // The form itself did save, so report what was saved alongside the error.
    if (scheduled.error) return { ...saved, error: scheduled.error };
    // Lands on the author-only preview, which confirms the schedule.
    redirect(publicPath(kind, id));
  }

  return saved;
}

export async function deleteContent(id: string): Promise<never> {
  const deleted = await deletePostWithMedia(id);

  if (deleted) {
    revalidatePath("/admin");
    revalidatePath(listPath(toContentKind(deleted.kind)));
  }
  redirect("/admin");
}

// Publishes every scheduled draft whose time has come. The route's secret is
// the gate, so there is no requireAuthor() here (013-scheduled-posts/plan.md
// §3). One statement: concurrent runs serialize on the row lock and the loser's
// WHERE no longer matches, so a retried or duplicate timer publishes nothing.
// The comparison uses the database's clock, so nothing goes out early.
//
// A scheduled publish deliberately takes the scheduled time as its
// published date, not original_published_at (017-architecture-deepening/
// spec.md §9 item 6), so it doesn't use publishNowSet.
export async function publishDueContent(): Promise<{ published: number }> {
  const rows = await db
    .update(posts)
    .set({
      publishedAt: sql`${posts.scheduledAt}`,
      scheduledAt: null,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        sql`${posts.scheduledAt} <= now()`,
        isNull(posts.publishedAt),
        publishable,
      ),
    )
    .returning({ id: posts.id, kind: posts.kind });

  for (const { id, kind } of rows) {
    // Per item, so one failure can't strand the rest.
    try {
      await claimNotificationAndSend(id);
      revalidateContentPaths(id, toContentKind(kind));
    } catch (error) {
      console.error(`Failed to finish publishing ${kind} ${id}:`, error);
    }
  }

  return { published: rows.length };
}
