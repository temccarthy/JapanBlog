import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import SanitizedMarkdown from "@/lib/sanitize";
import PhotoCarousel from "@/components/PhotoCarousel";
import { buttonClasses } from "@/components/Button";
import { PencilIcon } from "@/components/icons";
import ShareButton from "./ShareButton";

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
    <main className="mx-auto max-w-6xl w-full">
      {!isPublished && (
        <p className="mx-4 md:mx-6 mt-4 rounded-xl px-4 py-2.5 text-sm font-semibold bg-butter/40 text-[#7a4a00]">
          Preview — not yet published.
        </p>
      )}

      <div className="p-4 md:p-6">
        <PhotoCarousel
          photos={postPhotos}
          seed={post.id}
          overlay={
            <div>
              {post.publishedAt && (
                <p className="text-sm font-semibold opacity-90 mb-1">
                  {post.publishedAt.toLocaleString(undefined, {
                    dateStyle: "long",
                    timeStyle: "short",
                  })}
                </p>
              )}
              <h1 className="text-xl md:text-3xl font-extrabold leading-tight text-balance">
                {post.title}
              </h1>
            </div>
          }
        />
      </div>

      <div className="px-4 md:px-6 pb-10 max-w-2xl mx-auto">
        <div className="mb-4 flex items-center gap-2">
          <ShareButton />
          {session.role === "author" && (
            <Link
              href={`/admin/posts/${post.id}/edit`}
              className={buttonClasses({ variant: "ghost" })}
            >
              <PencilIcon className="size-[18px]" />
              Edit
            </Link>
          )}
        </div>
        <SanitizedMarkdown body={post.body} />
      </div>
    </main>
  );
}
