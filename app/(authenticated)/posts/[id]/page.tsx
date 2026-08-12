import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import SanitizedMarkdown from "@/lib/sanitize";
import PostImage from "@/components/PostImage";
import CopyLinkButton from "./CopyLinkButton";

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Independently re-verifies role here (not just proxy.ts's blanket
  // any-session guard) — an unpublished post must 404 for a reader and
  // preview for the author, on this exact route.
  const [session, post, postPhotos] = await Promise.all([
    getSession(),
    getPostOrNotFound(id),
    getPostPhotos(id),
  ]);

  const isPublished = post.publishedAt !== null;
  if (!isPublished && session.role !== "author") {
    notFound();
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      {!isPublished && (
        <p className="mb-4 border rounded px-3 py-2 text-sm bg-yellow-50 text-yellow-900">
          Preview — not yet published.
        </p>
      )}

      <h1 className="text-2xl font-semibold mb-2">{post.title}</h1>
      {post.publishedAt && (
        <p className="text-sm text-gray-600 mb-4">
          {post.publishedAt.toLocaleDateString()}
        </p>
      )}

      <CopyLinkButton />

      {postPhotos.length > 0 && (
        <div className="grid grid-cols-2 gap-2 my-6">
          {postPhotos.map((photo) => (
            <div
              key={photo.id}
              className="relative aspect-square rounded overflow-hidden border"
            >
              <PostImage
                src={photo.blobUrl}
                sizes="(max-width: 640px) 50vw, 300px"
              />
            </div>
          ))}
        </div>
      )}

      <div className="mt-6">
        <SanitizedMarkdown body={post.body} />
      </div>
    </main>
  );
}
