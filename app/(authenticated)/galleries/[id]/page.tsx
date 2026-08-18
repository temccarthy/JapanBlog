import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import { getPostComments } from "@/lib/comments";
import { publishGallery } from "@/lib/actions/galleries";
import Button from "@/components/Button";
import SanitizedMarkdown from "@/lib/sanitize";
import GalleryContent from "./GalleryContent";

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Independently re-verifies role here (not just proxy.ts's blanket
  // any-session guard) — an unpublished gallery must 404 for a reader and
  // preview for the author, same as posts/[id]/page.tsx.
  const [session, gallery, galleryPhotos] = await Promise.all([
    getSession(),
    getPostOrNotFound(id),
    getPostPhotos(id),
  ]);

  // This id belongs to a post, not a gallery — canonical URL is
  // /posts/{id}, so this route 404s rather than rendering it under the
  // wrong kind's page.
  if (gallery.kind !== "gallery") {
    notFound();
  }

  const isPublished = gallery.publishedAt !== null;
  if (!isPublished && session.role !== "author") {
    notFound();
  }

  // Comments only exist on published items (lib/actions/comments.ts
  // refuses to create one otherwise), so there's nothing to fetch for an
  // author's preview of a draft.
  const galleryComments = isPublished ? await getPostComments(gallery.id) : [];

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full">
      {!isPublished && (
        <div className="mx-4 md:mx-6 mt-4 rounded-xl px-4 py-2.5 bg-butter/40 text-[#7a4a00] flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm font-semibold">Preview — not yet published.</p>
          {session.role === "author" && gallery.title !== "" && (
            <form action={publishGallery.bind(null, gallery.id)}>
              <Button type="submit" size="sm">
                Publish
              </Button>
            </form>
          )}
        </div>
      )}

      <GalleryContent
        photos={galleryPhotos}
        title={gallery.title}
        publishedAtLabel={
          gallery.publishedAt
            ? gallery.publishedAt.toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : null
        }
        galleryId={gallery.id}
        isAuthor={session.role === "author"}
        isPublished={isPublished}
        comments={galleryComments}
      >
        <SanitizedMarkdown body={gallery.body} photos={galleryPhotos} />
      </GalleryContent>
    </main>
  );
}
