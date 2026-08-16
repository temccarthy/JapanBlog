import { and, asc, desc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";
import { buildSnippet, TIMELINE_PAGE_SIZE, type TimelineParams } from "@/lib/timeline";

export { parseTimelineParams, TIMELINE_PAGE_SIZE } from "@/lib/timeline";
export type { TimelineParams, TimelineSort } from "@/lib/timeline";

export async function getPostOrNotFound(id: string) {
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) {
    notFound();
  }
  return post;
}

export async function getPostPhotos(postId: string) {
  return db
    .select()
    .from(photos)
    .where(eq(photos.postId, postId))
    .orderBy(asc(photos.position));
}

// One query for every listed post's photos, ordered by position — the
// first occurrence per postId encountered below is the lowest-position
// one, so photoByPost gives each post its "cover" photo without an N+1
// query per post. Shared by the timeline and admin list, which both
// render a representative thumbnail per post.
export async function getRepresentativePhotosByPost(postIds: string[]) {
  const allPhotos = postIds.length
    ? await db
        .select()
        .from(photos)
        .where(inArray(photos.postId, postIds))
        .orderBy(asc(photos.position))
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

export type TimelinePost = typeof posts.$inferSelect & {
  searchSnippet?: string;
};

// Owns the query-building for the timeline: filtering (publish state +
// optional keyword search over title/body), sorting, and paging, plus the
// count() needed to clamp an out-of-range `page` and render "Page X of Y".
// A stale bookmarked page link should still land somewhere useful rather
// than erroring or rendering empty.
export async function getTimelinePosts(params: TimelineParams): Promise<{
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
        isNotNull(posts.publishedAt),
        or(ilike(posts.title, likeQuery), ilike(posts.body, likeQuery)),
      )
    : isNotNull(posts.publishedAt);

  const [{ count: totalCount }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(posts)
    .where(whereClause);

  const totalPages = Math.max(
    1,
    Math.ceil(Number(totalCount) / TIMELINE_PAGE_SIZE),
  );
  const page = Math.min(requestedPage, totalPages);

  const rows = await db
    .select()
    .from(posts)
    .where(whereClause)
    // A secondary sort key (id) makes paging deterministic even when two
    // posts share the exact same publishedAt — without it, rows tied on
    // the primary key could land on either side of a page boundary
    // differently across two separate queries, duplicating or skipping a
    // post as a reader pages through.
    .orderBy(
      sort === "old" ? asc(posts.publishedAt) : desc(posts.publishedAt),
      asc(posts.id),
    )
    .limit(TIMELINE_PAGE_SIZE)
    .offset((page - 1) * TIMELINE_PAGE_SIZE);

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
