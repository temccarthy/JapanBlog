import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPostLocations, getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import { getPostComments } from "@/lib/comments";
import { publishPost } from "@/lib/actions/posts";
import Button from "@/components/Button";
import SanitizedMarkdown from "@/lib/sanitize";
import PostContent from "./PostContent";

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Independently re-verifies role here (not just proxy.ts's blanket
  // any-session guard) — an unpublished post must 404 for a reader and
  // preview for the author, on this exact route.
  const [session, post, postPhotos, locations] = await Promise.all([
    getSession(),
    getPostOrNotFound(id),
    getPostPhotos(id),
    getPostLocations(id),
  ]);

  // This id belongs to a gallery, not a post — canonical URL is
  // /galleries/{id}, so this route 404s rather than rendering it under
  // the wrong kind's page.
  if (post.kind !== "post") {
    notFound();
  }

  const isPublished = post.publishedAt !== null;
  if (!isPublished && session.role !== "author") {
    notFound();
  }

  // Comments only exist on published posts (lib/actions/comments.ts
  // refuses to create one otherwise), so there's nothing to fetch for an
  // author's preview of a draft.
  const postComments = isPublished ? await getPostComments(post.id) : [];

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full">
      {!isPublished && (
        <div className="mx-4 md:mx-6 mt-4 rounded-xl px-4 py-2.5 bg-butter/40 text-[#7a4a00] flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm font-semibold">Preview — not yet published.</p>
          {session.role === "author" && post.title !== "" && (
            <form action={publishPost.bind(null, post.id)}>
              <Button type="submit" size="sm">
                Publish
              </Button>
            </form>
          )}
        </div>
      )}

      <PostContent
        photos={postPhotos}
        seed={post.id}
        title={post.title}
        publishedAtLabel={
          post.publishedAt
            ? post.publishedAt.toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : null
        }
        locationLabels={locations.map((loc) => loc.locationLabel)}
        postId={post.id}
        isAuthor={session.role === "author"}
        isPublished={isPublished}
        comments={postComments}
      >
        <SanitizedMarkdown body={post.body} photos={postPhotos} />
      </PostContent>
    </main>
  );
}
