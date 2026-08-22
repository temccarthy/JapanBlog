import { and, asc, desc, eq, ilike, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { photos, postPhotos, posts } from "@/lib/db/schema";
import { buildSnippet, TIMELINE_PAGE_SIZE, type TimelineParams } from "@/lib/timeline";
import type { ParsedLocation } from "@/lib/location";

export { parseTimelineParams, TIMELINE_PAGE_SIZE } from "@/lib/timeline";
export type { TimelineParams, TimelineSort } from "@/lib/timeline";

export async function getPostOrNotFound(id: string) {
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) {
    notFound();
  }
  return post;
}

// Backs LocationPicker's "use a previous location" shortcut — lets the
// author reuse a place they've already pinned exactly, instead of
// re-placing the pin by hand every time (e.g. their home base, a
// recurring restaurant). Ordered most-recently-touched first, deduped by
// exact coordinates (location fields are all-or-nothing per
// lib/location.ts, so latitude non-null implies longitude/locationLabel
// are too — the `as` casts below just narrow past Drizzle's nullable
// column types). excludePostId keeps the post being edited from
// suggesting its own current location back to itself.
export async function getSavedLocations(excludePostId?: string): Promise<ParsedLocation[]> {
  const rows = await db
    .select({
      latitude: posts.latitude,
      longitude: posts.longitude,
      locationLabel: posts.locationLabel,
    })
    .from(posts)
    .where(
      excludePostId
        ? and(isNotNull(posts.latitude), ne(posts.id, excludePostId))
        : isNotNull(posts.latitude),
    )
    .orderBy(desc(posts.updatedAt));

  const seen = new Set<string>();
  const result: ParsedLocation[] = [];
  for (const row of rows) {
    const key = `${row.latitude},${row.longitude}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      latitude: row.latitude as number,
      longitude: row.longitude as number,
      locationLabel: row.locationLabel as string,
    });
  }
  return result;
}

// Backs the admin page's "Total photos" stat — every distinct uploaded
// blob site-wide (photos.contentHash is unique, so this is a dedup'd
// count, not a count of postPhotos attachments — the same photo reused
// across multiple posts still counts once), independent of the admin
// page's post/gallery tab filter since photos aren't scoped to one kind.
export async function getTotalPhotoCount(): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(photos);
  return row?.count ?? 0;
}

export async function getPostPhotos(postId: string) {
  return db
    .select({
      id: photos.id,
      blobUrl: photos.blobUrl,
      thumbUrl: photos.thumbUrl,
      position: postPhotos.position,
    })
    .from(postPhotos)
    .innerJoin(photos, eq(postPhotos.photoId, photos.id))
    .where(eq(postPhotos.postId, postId))
    .orderBy(asc(postPhotos.position));
}

// One query for every listed post's photos, ordered by position — the
// first occurrence per postId encountered below is the lowest-position
// one, so photoByPost gives each post its "cover" photo without an N+1
// query per post. Shared by the timeline and admin list, which both
// render a representative thumbnail per post.
export async function getRepresentativePhotosByPost(postIds: string[]) {
  const allPhotos = postIds.length
    ? await db
        .select({
          postId: postPhotos.postId,
          id: photos.id,
          blobUrl: photos.blobUrl,
          thumbUrl: photos.thumbUrl,
          position: postPhotos.position,
        })
        .from(postPhotos)
        .innerJoin(photos, eq(postPhotos.photoId, photos.id))
        .where(inArray(postPhotos.postId, postIds))
        .orderBy(asc(postPhotos.position))
    : [];

  const photoByPost = new Map<string, (typeof allPhotos)[number]>();
  const countByPost = new Map<string, number>();
  for (const photo of allPhotos) {
    if (!photoByPost.has(photo.postId)) {
      photoByPost.set(photo.postId, photo);
    }
    countByPost.set(photo.postId, (countByPost.get(photo.postId) ?? 0) + 1);
  }

  return { photoByPost, countByPost };
}

// Backs the gallery editor's "pull from an existing post" photo picker
// (010-galleries/plan.md §6) — every post (published or draft, per spec
// §4's scenario), each with its full photo list, one batched query rather
// than an N+1 per post. Filtered to kind='post': the picker pulls photos
// in from a post, not from another gallery (spec §2).
export async function getPostsWithPhotosForPicker() {
  const rows = await db
    .select({
      postId: posts.id,
      postTitle: posts.title,
      postPublishedAt: posts.publishedAt,
      postCreatedAt: posts.createdAt,
      photoId: photos.id,
      blobUrl: photos.blobUrl,
      thumbUrl: photos.thumbUrl,
    })
    .from(postPhotos)
    .innerJoin(photos, eq(postPhotos.photoId, photos.id))
    .innerJoin(posts, eq(postPhotos.postId, posts.id))
    .where(eq(posts.kind, "post"))
    .orderBy(desc(posts.createdAt), asc(postPhotos.position));

  const postsById = new Map<
    string,
    {
      id: string;
      title: string;
      publishedAt: Date | null;
      createdAt: Date;
      photos: { id: string; blobUrl: string; thumbUrl: string | null }[];
    }
  >();
  for (const row of rows) {
    let entry = postsById.get(row.postId);
    if (!entry) {
      entry = {
        id: row.postId,
        title: row.postTitle,
        publishedAt: row.postPublishedAt,
        createdAt: row.postCreatedAt,
        photos: [],
      };
      postsById.set(row.postId, entry);
    }
    entry.photos.push({ id: row.photoId, blobUrl: row.blobUrl, thumbUrl: row.thumbUrl });
  }

  return [...postsById.values()];
}

export type TimelinePost = typeof posts.$inferSelect & {
  searchSnippet?: string;
};

// Owns the query-building for the timeline: filtering (publish state,
// kind, + optional keyword search over title/body), sorting, and paging,
// plus the count() needed to clamp an out-of-range `page` and render
// "Page X of Y". A stale bookmarked page link should still land somewhere
// useful rather than erroring or rendering empty. Shared by the home
// timeline (kind: "post") and the galleries list (kind: "gallery",
// 010-galleries) — same search/sort/paging behavior either way, just
// scoped to one kind at a time.
export async function getTimelinePosts(
  params: TimelineParams,
  kind: "post" | "gallery" = "post",
): Promise<{
  posts: TimelinePost[];
  page: number;
  totalPages: number;
  totalCount: number;
}> {
  const { sort, q, page: requestedPage } = params;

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

  // A secondary sort key (id) makes paging deterministic even when two
  // posts share the exact same publishedAt — without it, rows tied on
  // the primary key could land on either side of a page boundary
  // differently across two separate queries, duplicating or skipping a
  // post as a reader pages through.
  const orderBy = [
    sort === "old" ? asc(posts.publishedAt) : desc(posts.publishedAt),
    asc(posts.id),
  ] as const;

  const fetchRows = (forPage: number) =>
    db
      .select()
      .from(posts)
      .where(whereClause)
      .orderBy(...orderBy)
      .limit(TIMELINE_PAGE_SIZE)
      .offset((forPage - 1) * TIMELINE_PAGE_SIZE);

  // The count and the requested page's rows don't depend on each other, so
  // fire both Neon HTTP round trips concurrently instead of back-to-back —
  // this is on the critical path for every reader's page load (TTFB), not
  // just an author-only screen. Only when requestedPage overshoots the
  // real page count (a stale bookmarked link) do we pay a third round trip
  // to refetch the clamped page — the common case stays at one round trip.
  const [[{ count: totalCount }], optimisticRows] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(posts).where(whereClause),
    fetchRows(requestedPage),
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(Number(totalCount) / TIMELINE_PAGE_SIZE),
  );
  const page = Math.min(requestedPage, totalPages);

  const rows = page === requestedPage ? optimisticRows : await fetchRows(page);

  // Snippets only matter for body-only matches — a title match is already
  // visible on the card, so there's nothing useful to excerpt.
  const withSnippets: TimelinePost[] = q
    ? rows.map((post) => {
        const matchesTitle = post.title.toLowerCase().includes(q.toLowerCase());
        if (matchesTitle) return post;
        const searchSnippet = buildSnippet(post.body, q);
        return searchSnippet ? { ...post, searchSnippet } : post;
      })
    : rows;

  return {
    posts: withSnippets,
    page,
    totalPages,
    totalCount: Number(totalCount),
  };
}
