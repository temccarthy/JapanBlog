import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import { publishPost } from "@/lib/actions/posts";
import Button, { buttonClasses } from "@/components/Button";
import { PencilIcon } from "@/components/icons";
import ShareButton from "./ShareButton";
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
        body={post.body}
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
      >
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
      </PostContent>
    </main>
  );
}
