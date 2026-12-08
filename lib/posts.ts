import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import { cache } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { photos, postLocations, postMedia, posts, videos } from "@/lib/db/schema";
import { buildSnippet, type TimelineSort } from "@/lib/timeline";
import type { ParsedLocation } from "@/lib/location";
import { photoDisplayUrls, type MediaItem, type PhotoDisplay } from "@/lib/media";

export { parseTimelineParams, TIMELINE_BATCH_SIZE } from "@/lib/timeline";
export type { TimelineParams, TimelineSort } from "@/lib/timeline";

// cache(): generateMetadata and the page both call this for the same id in
// one request, so it should hit the database once.
export const getPostOrNotFound = cache(async (id: string) => {
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) {
    notFound();
  }
  return post;
});

// Backs LocationPicker's "use a previous location" shortcut — lets the
// author reuse a place they've already pinned exactly, instead of
// re-placing the pin by hand every time (e.g. their home base, a
// recurring restaurant). Every location ever pinned on any post, primary
// or secondary (011-multiple-post-locations/spec.md §5), deduped by exact
// coordinates, ordered by the owning post's most-recently-touched first —
// a location row has no timestamp of its own, "most recently touched" is
// a property of the post, so this joins back to posts for updatedAt.
// excludePostId keeps the post being edited from suggesting its own
// current locations back to itself.
export async function getSavedLocations(excludePostId?: string): Promise<ParsedLocation[]> {
  const rows = await db
    .select({
      latitude: postLocations.latitude,
      longitude: postLocations.longitude,
      locationLabel: postLocations.locationLabel,
    })
    .from(postLocations)
    .innerJoin(posts, eq(postLocations.postId, posts.id))
    .where(excludePostId ? ne(postLocations.postId, excludePostId) : undefined)
    .orderBy(desc(posts.updatedAt));

  const seen = new Set<string>();
  const result: ParsedLocation[] = [];
  for (const row of rows) {
    const key = `${row.latitude},${row.longitude}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      latitude: row.latitude,
      longitude: row.longitude,
      locationLabel: row.locationLabel,
    });
  }
  return result;
}

// The full ordered list of one post's locations — backs the editor
// (LocationPicker's initial value) and, via the map page, the pin list.
// Ordered by position, so [0] is the primary (011-multiple-post-locations/
// plan.md §2).
export async function getPostLocations(postId: string): Promise<ParsedLocation[]> {
  return db
    .select({
      latitude: postLocations.latitude,
      longitude: postLocations.longitude,
      locationLabel: postLocations.locationLabel,
    })
    .from(postLocations)
    .where(eq(postLocations.postId, postId))
    .orderBy(asc(postLocations.position));
}

// The primary (position = 0) location for a whole list of posts at once —
// backs the timeline, the admin list, and any other place that renders
// only the one text label a post shows (spec §5). Batched the same way as
// getRepresentativeMediaByPost: one query, a Map keyed by postId, no N+1.
export async function getPrimaryLocationsByPost(
  postIds: string[],
): Promise<Map<string, ParsedLocation>> {
  const rows = postIds.length
    ? await db
        .select({
          postId: postLocations.postId,
          latitude: postLocations.latitude,
          longitude: postLocations.longitude,
          locationLabel: postLocations.locationLabel,
        })
        .from(postLocations)
        .where(and(inArray(postLocations.postId, postIds), eq(postLocations.position, 0)))
    : [];

  const result = new Map<string, ParsedLocation>();
  for (const row of rows) {
    result.set(row.postId, {
      latitude: row.latitude,
      longitude: row.longitude,
      locationLabel: row.locationLabel,
    });
  }
  return result;
}

// Backs the admin page's "Total photos" stat — every distinct uploaded
// blob site-wide (photos.contentHash is unique, so this is a dedup'd
// count, not a count of postMedia attachments — the same photo reused
// across multiple posts still counts once), independent of the admin
// page's post/gallery tab filter since photos aren't scoped to one kind.
export async function getTotalPhotoCount(): Promise<number> {
  // Uploads only — an external image (016-external-images/plan.md §2) has
  // no blob of its own.
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(photos)
    .where(isNotNull(photos.blobUrl));
  return row?.count ?? 0;
}

// A row satisfying neither branch (both FKs null, or somehow both set)
// would mean lib/actions/media.ts's exactly-one-of invariant broke — loudly
// dropping it here, rather than silently rendering nothing, surfaces that
// as a bug instead of a mysteriously-missing media item
// (012-video-support/plan.md §1, §2).
function toMediaItem(row: {
  id: string;
  photoId: string | null;
  photoBlobUrl: string | null;
  photoThumbUrl: string | null;
  photoSourceUrl: string | null;
  videoId: string | null;
  videoYoutubeId: string | null;
  position: number;
}): MediaItem | null {
  if (row.photoId) {
    const display = photoDisplayUrls({
      id: row.photoId,
      blobUrl: row.photoBlobUrl,
      thumbUrl: row.photoThumbUrl,
      sourceUrl: row.photoSourceUrl,
    });
    if (display) {
      return {
        type: "photo",
        id: row.id,
        photoId: row.photoId,
        ...display,
        position: row.position,
      };
    }
  }
  if (row.videoId && row.videoYoutubeId) {
    return {
      type: "video",
      id: row.id,
      videoId: row.videoId,
      youtubeId: row.videoYoutubeId,
      position: row.position,
    };
  }
  console.error("post_media row satisfies neither photo nor video branch:", row.id);
  return null;
}

export async function getPostMedia(postId: string): Promise<MediaItem[]> {
  const rows = await db
    .select({
      id: postMedia.id,
      photoId: photos.id,
      photoBlobUrl: photos.blobUrl,
      photoThumbUrl: photos.thumbUrl,
      photoSourceUrl: photos.sourceUrl,
      videoId: videos.id,
      videoYoutubeId: videos.youtubeId,
      position: postMedia.position,
    })
    .from(postMedia)
    .leftJoin(photos, eq(postMedia.photoId, photos.id))
    .leftJoin(videos, eq(postMedia.videoId, videos.id))
    .where(eq(postMedia.postId, postId))
    // id breaks a position tie so "photo N" means the same item here as in
    // lib/media-attachments.ts's changeOrder.
    .orderBy(asc(postMedia.position), asc(postMedia.id));

  return rows.map(toMediaItem).filter((item) => item !== null);
}

export type AdjacentPost = {
  id: string;
  title: string;
  media: MediaItem | null;
};

// The published posts on either side of `post` in the timeline's default
// (newest-first) order, for the "Older / Newer" links at the end of a post.
// Same ordering as getTimelinePosts (publishedAt, then id as the tie-break)
// so "older" always means "the next one down the home page".
//
// The comparison is against the post's own stored publishedAt (a subquery),
// not a Date passed in from JS: Postgres keeps microseconds and a JS Date
// only milliseconds, so the truncated value made the post itself compare as
// "newer" than itself.
export async function getAdjacentPosts(postId: string): Promise<{
  older: AdjacentPost | null;
  newer: AdjacentPost | null;
}> {
  const published = and(eq(posts.kind, "post"), isNotNull(posts.publishedAt), ne(posts.id, postId));
  const current = sql`(select ${posts.publishedAt} from ${posts} where ${posts.id} = ${postId})`;
  const [[older], [newer]] = await Promise.all([
    db
      .select({ id: posts.id, title: posts.title })
      .from(posts)
      .where(
        and(
          published,
          or(
            sql`${posts.publishedAt} < ${current}`,
            and(sql`${posts.publishedAt} = ${current}`, gt(posts.id, postId)),
          ),
        ),
      )
      .orderBy(desc(posts.publishedAt), asc(posts.id))
      .limit(1),
    db
      .select({ id: posts.id, title: posts.title })
      .from(posts)
      .where(
        and(
          published,
          or(
            sql`${posts.publishedAt} > ${current}`,
            and(sql`${posts.publishedAt} = ${current}`, lt(posts.id, postId)),
          ),
        ),
      )
      .orderBy(asc(posts.publishedAt), desc(posts.id))
      .limit(1),
  ]);

  const ids = [older?.id, newer?.id].filter((id): id is string => !!id);
  const { mediaByPost } = await getRepresentativeMediaByPost(ids);
  const withMedia = (row: { id: string; title: string } | undefined) =>
    row ? { ...row, media: mediaByPost.get(row.id) ?? null } : null;
  return { older: withMedia(older), newer: withMedia(newer) };
}

// One query for every listed post's media, ordered by position — the
// first occurrence per postId encountered below is the lowest-position
// one, so mediaByPost gives each post its "cover" item (photo or video)
// without an N+1 query per post. Shared by the timeline and admin list,
// which both render a representative thumbnail per post.
export async function getRepresentativeMediaByPost(postIds: string[]): Promise<{
  mediaByPost: Map<string, MediaItem>;
  countByPost: Map<string, number>;
}> {
  const rows = postIds.length
    ? await db
        .select({
          postId: postMedia.postId,
          id: postMedia.id,
          photoId: photos.id,
          photoBlobUrl: photos.blobUrl,
          photoThumbUrl: photos.thumbUrl,
          photoSourceUrl: photos.sourceUrl,
          videoId: videos.id,
          videoYoutubeId: videos.youtubeId,
          position: postMedia.position,
        })
        .from(postMedia)
        .leftJoin(photos, eq(postMedia.photoId, photos.id))
        .leftJoin(videos, eq(postMedia.videoId, videos.id))
        .where(inArray(postMedia.postId, postIds))
        .orderBy(asc(postMedia.position))
    : [];

  const mediaByPost = new Map<string, MediaItem>();
  const countByPost = new Map<string, number>();
  for (const row of rows) {
    countByPost.set(row.postId, (countByPost.get(row.postId) ?? 0) + 1);
    if (mediaByPost.has(row.postId)) continue;
    const item = toMediaItem(row);
    if (item) mediaByPost.set(row.postId, item);
  }

  return { mediaByPost, countByPost };
}

// Backs the post and gallery editors' "pull from an existing post or
// gallery" photo picker (010-galleries/plan.md §6, 014-pinned-galleries/
// plan.md §5) — every post and gallery (published or draft), each with its
// full photo list, one batched query rather than an N+1. excludeId leaves
// out the item being edited. Photo-only, deliberately: pulling a video in
// from another post isn't in 012-video-support/spec.md §5, and pasting the
// link again costs the author nothing (012-video-support/plan.md §8).
// External images are photos, so they come along (016-external-images).
export async function getPostsWithPhotosForPicker(excludeId?: string) {
  const rows = await db
    .select({
      postId: posts.id,
      postKind: posts.kind,
      postTitle: posts.title,
      postPublishedAt: posts.publishedAt,
      postCreatedAt: posts.createdAt,
      photoId: photos.id,
      blobUrl: photos.blobUrl,
      thumbUrl: photos.thumbUrl,
      sourceUrl: photos.sourceUrl,
    })
    .from(postMedia)
    .innerJoin(photos, eq(postMedia.photoId, photos.id))
    .innerJoin(posts, eq(postMedia.postId, posts.id))
    .where(excludeId ? ne(posts.id, excludeId) : undefined)
    .orderBy(desc(posts.createdAt), asc(postMedia.position));

  const postsById = new Map<
    string,
    {
      id: string;
      kind: string;
      title: string;
      publishedAt: Date | null;
      createdAt: Date;
      photos: ({ id: string } & PhotoDisplay)[];
    }
  >();
  for (const row of rows) {
    let entry = postsById.get(row.postId);
    if (!entry) {
      entry = {
        id: row.postId,
        kind: row.postKind,
        title: row.postTitle,
        publishedAt: row.postPublishedAt,
        createdAt: row.postCreatedAt,
        photos: [],
      };
      postsById.set(row.postId, entry);
    }
    const display = photoDisplayUrls({
      id: row.photoId,
      blobUrl: row.blobUrl,
      thumbUrl: row.thumbUrl,
      sourceUrl: row.sourceUrl,
    });
    if (display) entry.photos.push({ id: row.photoId, ...display });
  }

  return [...postsById.values()];
}

// One card in a list (home, galleries, search), as plain serializable data:
// the list is a client component, and later batches arrive from a Server
// Action, so dates travel as ISO strings (specs/020-load-as-you-scroll/
// plan.md §1). No body: a card never shows it.
export type TimelineItem = {
  id: string;
  title: string;
  publishedAt: string;
  pinnedAt: string | null;
  searchSnippet?: string;
  media: MediaItem | null;
  mediaCount: number;
  placeLabel: string | null;
};

export type TimelineBatchQuery = {
  kind: "post" | "gallery";
  sort: TimelineSort;
  q: string | null;
  offset: number;
  limit: number;
};

// Owns the query-building for the lists: filtering (publish state, kind,
// + optional keyword search over title/body), sorting, and one batch of
// rows. Shared by the home timeline (kind: "post") and the galleries list
// (kind: "gallery", 010-galleries). Fetches limit + 1 rows so `hasMore`
// comes from the same round trip, with no count(*).
//
// `firstBody` is the first row's body, for the home page's lead post (the
// only place a body is shown); the batch action never passes it on.
export async function getTimelineBatch({
  kind,
  sort,
  q,
  offset,
  limit,
}: TimelineBatchQuery): Promise<{
  items: TimelineItem[];
  hasMore: boolean;
  firstBody: string | null;
}> {
  // Escapes LIKE's own wildcard syntax (% and _, plus the backslash that
  // escapes them) so a literal '%' or '_' typed by the searcher matches
  // itself instead of being interpreted as a pattern character.
  const likeQuery = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : undefined;

  const whereClause = likeQuery
    ? and(
        eq(posts.kind, kind),
        isNotNull(posts.publishedAt),
        or(ilike(posts.title, likeQuery), ilike(posts.body, likeQuery)),
      )
    : and(eq(posts.kind, kind), isNotNull(posts.publishedAt));

  // A secondary sort key (id) makes batches deterministic even when two
  // posts share the exact same publishedAt; without it, rows tied on the
  // primary key could land on either side of a batch boundary differently
  // across two separate queries, duplicating or skipping a post.
  // Pinned galleries lead the whole result (014-pinned-galleries/plan.md §2);
  // a post never has a pin, so this is a no-op for the home timeline.
  const orderBy = [
    ...(kind === "gallery" ? [sql`${posts.pinnedAt} desc nulls last`] : []),
    sort === "old" ? asc(posts.publishedAt) : desc(posts.publishedAt),
    asc(posts.id),
  ];

  const fetched = await db
    .select({
      id: posts.id,
      title: posts.title,
      body: posts.body,
      publishedAt: posts.publishedAt,
      pinnedAt: posts.pinnedAt,
    })
    .from(posts)
    .where(whereClause)
    .orderBy(...orderBy)
    .limit(limit + 1)
    .offset(offset);

  const hasMore = fetched.length > limit;
  const rows = hasMore ? fetched.slice(0, limit) : fetched;

  const ids = rows.map((row) => row.id);
  const [{ mediaByPost, countByPost }, locationByPost] = await Promise.all([
    getRepresentativeMediaByPost(ids),
    // Only post cards show a place.
    kind === "post" ? getPrimaryLocationsByPost(ids) : new Map<string, ParsedLocation>(),
  ]);

  const items: TimelineItem[] = rows.map((row) => {
    const item: TimelineItem = {
      id: row.id,
      title: row.title,
      // The where clause guarantees publishedAt is set.
      publishedAt: row.publishedAt!.toISOString(),
      pinnedAt: row.pinnedAt?.toISOString() ?? null,
      media: mediaByPost.get(row.id) ?? null,
      mediaCount: countByPost.get(row.id) ?? 0,
      placeLabel: locationByPost.get(row.id)?.locationLabel ?? null,
    };
    // Snippets only matter for body-only matches: a title match is already
    // visible on the card, so there's nothing useful to excerpt.
    if (q && !row.title.toLowerCase().includes(q.toLowerCase())) {
      const searchSnippet = buildSnippet(row.body, q);
      if (searchSnippet) item.searchSnippet = searchSnippet;
    }
    return item;
  });

  return { items, hasMore, firstBody: rows[0]?.body ?? null };
}
