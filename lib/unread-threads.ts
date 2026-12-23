import { publicPath, type ContentKind } from "@/lib/content-kind";
import { groupComments, type Comment } from "@/lib/group-comments";

// Split out from lib/notifications.ts so this grouping/filtering logic can
// be unit tested without a live DB connection — same reasoning as
// lib/group-comments.ts's own split from lib/comments.ts.

export interface UnreadThreadItem {
  id: string;
  authorName: string;
  body: string;
  createdAt: Date;
}

export interface UnreadThread {
  postId: string;
  postTitle: string;
  // The post's or gallery's own page, without the comment hash.
  path: string;
  // Anchor target for the thread as a whole — the top-level comment's id,
  // whether or not the top-level comment itself is one of the unread items
  // (a thread can be "unread" purely because of an unread reply under an
  // already-read top-level comment).
  topLevelId: string;
  items: UnreadThreadItem[];
}

// Groups every unread comment/reply into per-thread buckets for the
// notification bell (009-comment-notifications/plan.md §2). Reuses
// groupComments rather than a second grouping function: each post's full
// comment list is grouped into top-level/replies exactly as the post page
// itself does, then filtered down to just the unread items.
export function buildUnreadThreads(
  commentsByPostId: Map<string, Comment[]>,
  contentByPostId: Map<string, { title: string; kind: ContentKind }>,
): UnreadThread[] {
  const threads: UnreadThread[] = [];

  for (const [postId, postComments] of commentsByPostId) {
    // Missing only if the post was deleted between the two reads, and its
    // comments went with it.
    const content = contentByPostId.get(postId);
    if (!content) continue;
    for (const topLevel of groupComments(postComments)) {
      // readAt alone is normally sufficient (createComment stamps it at
      // insert for byAuthor rows), but this filter is a cheap, explicit
      // backstop for spec §5's "never mark the author's own comments
      // unread" requirement rather than relying solely on that single
      // write path staying correct forever.
      const unreadItems = [topLevel, ...topLevel.replies]
        .filter((c) => c.readAt === null && c.deletedAt === null && !c.byAuthor)
        .map((c) => ({
          id: c.id,
          authorName: c.authorName,
          body: c.body,
          createdAt: c.createdAt,
        }));
      if (unreadItems.length === 0) continue;
      threads.push({
        postId,
        postTitle: content.title,
        path: publicPath(content.kind, postId),
        topLevelId: topLevel.id,
        items: unreadItems,
      });
    }
  }

  return threads;
}
