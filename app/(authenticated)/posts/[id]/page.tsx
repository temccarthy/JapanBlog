import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentMetadata } from "@/lib/content-title";
import { formatDate } from "@/lib/format-date";
import { getSession } from "@/lib/session";
import {
  getAdjacentPosts,
  getPostLocations,
  getPostMedia,
  getPostOrNotFound,
} from "@/lib/posts";
import { getPostComments } from "@/lib/comments";
import { publishContent } from "@/lib/actions/content";
import { canViewContent } from "@/lib/content-kind";
import Button from "@/components/Button";
import ScheduledLabel from "@/components/ScheduledLabel";
import SanitizedMarkdown from "@/lib/sanitize";
import AdjacentPosts from "@/components/AdjacentPosts";
import PostContent from "./PostContent";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  return contentMetadata((await params).id, "post");
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Independently re-verifies role here (not just proxy.ts's blanket
  // any-session guard) — an unpublished post must 404 for a reader and
  // preview for the author, on this exact route.
  const [session, post, postMedia, locations] = await Promise.all([
    getSession(),
    getPostOrNotFound(id),
    getPostMedia(id),
    getPostLocations(id),
  ]);

  // This id belongs to a gallery, not a post — canonical URL is
  // /galleries/{id}, so this route 404s rather than rendering it under
  // the wrong kind's page.
  if (post.kind !== "post") {
    notFound();
  }

  const isPublished = post.publishedAt !== null;
  if (!canViewContent(post, session.role)) {
    notFound();
  }

  // Comments only exist on published posts (lib/actions/comments.ts
  // refuses to create one otherwise), so there's nothing to fetch for an
  // author's preview of a draft.
  const [postComments, adjacent] = post.publishedAt
    ? await Promise.all([
        getPostComments(post.id),
        getAdjacentPosts(post.id),
      ])
    : [[], { older: null, newer: null }];

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full">
      {!isPublished && (
        <div className="mx-4 md:mx-6 mt-4 rounded-xl px-4 py-2.5 bg-notice-tint text-notice flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-semibold">Preview — not yet published.</p>
            {session.role === "author" && post.scheduledAt && (
              <p className="text-sm">
                <ScheduledLabel scheduledAt={post.scheduledAt} />
              </p>
            )}
          </div>
          {session.role === "author" && post.title !== "" && (
            <form action={publishContent.bind(null, post.id)}>
              <Button type="submit" size="sm">
                Publish
              </Button>
            </form>
          )}
        </div>
      )}

      <PostContent
        media={postMedia}
        seed={post.id}
        title={post.title}
        publishedAtLabel={
          post.publishedAt
            ? formatDate(post.publishedAt)
            : null
        }
        locations={locations}
        postId={post.id}
        isAuthor={session.role === "author"}
        isPublished={isPublished}
        comments={postComments}
        adjacentPosts={<AdjacentPosts older={adjacent.older} newer={adjacent.newer} />}
      >
        <SanitizedMarkdown body={post.body} media={postMedia} />
      </PostContent>
    </main>
  );
}
