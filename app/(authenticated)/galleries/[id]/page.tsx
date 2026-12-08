import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contentMetadata } from "@/lib/content-title";
import { formatDate } from "@/lib/format-date";
import { getSession } from "@/lib/session";
import { getPostMedia, getPostOrNotFound } from "@/lib/posts";
import { getPostComments } from "@/lib/comments";
import { publishContent } from "@/lib/actions/content";
import { canViewContent } from "@/lib/content-kind";
import Button from "@/components/Button";
import ScheduledLabel from "@/components/ScheduledLabel";
import SanitizedMarkdown from "@/lib/sanitize";
import GalleryContent from "./GalleryContent";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  return contentMetadata((await params).id, "gallery");
}

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Independently re-verifies role here (not just proxy.ts's blanket
  // any-session guard) — an unpublished gallery must 404 for a reader and
  // preview for the author, same as posts/[id]/page.tsx.
  const [session, gallery, galleryMedia] = await Promise.all([
    getSession(),
    getPostOrNotFound(id),
    getPostMedia(id),
  ]);

  // This id belongs to a post, not a gallery — canonical URL is
  // /posts/{id}, so this route 404s rather than rendering it under the
  // wrong kind's page.
  if (gallery.kind !== "gallery") {
    notFound();
  }

  const isPublished = gallery.publishedAt !== null;
  if (!canViewContent(gallery, session.role)) {
    notFound();
  }

  // Comments only exist on published items (lib/actions/comments.ts
  // refuses to create one otherwise), so there's nothing to fetch for an
  // author's preview of a draft.
  const galleryComments = isPublished ? await getPostComments(gallery.id) : [];

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full">
      {!isPublished && (
        <div className="mx-4 md:mx-6 mt-4 rounded-xl px-4 py-2.5 bg-notice-tint text-notice flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-semibold">Preview — not yet published.</p>
            {session.role === "author" && gallery.scheduledAt && (
              <p className="text-sm">
                <ScheduledLabel scheduledAt={gallery.scheduledAt} />
              </p>
            )}
          </div>
          {session.role === "author" && gallery.title !== "" && (
            <form action={publishContent.bind(null, gallery.id)}>
              <Button type="submit" size="sm">
                Publish
              </Button>
            </form>
          )}
        </div>
      )}

      <GalleryContent
        media={galleryMedia}
        title={gallery.title}
        publishedAtLabel={
          gallery.publishedAt
            ? formatDate(gallery.publishedAt)
            : null
        }
        galleryId={gallery.id}
        isAuthor={session.role === "author"}
        isPublished={isPublished}
        comments={galleryComments}
      >
        <SanitizedMarkdown body={gallery.body} media={galleryMedia} />
      </GalleryContent>
    </main>
  );
}
