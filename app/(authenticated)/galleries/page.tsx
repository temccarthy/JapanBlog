import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format-date";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  getRepresentativeMediaByPost,
  getTimelinePosts,
  parseTimelineParams,
} from "@/lib/posts";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import NewPostButton from "@/components/NewPostButton";
import PinBadge from "@/components/PinBadge";
import MediaCountBadge from "@/components/MediaCountBadge";
import TimelineControls from "@/components/TimelineControls";
import Pagination from "@/components/Pagination";
import SearchSnippet from "@/components/SearchSnippet";
import { placeholderGradientFor } from "@/lib/placeholderGradient";

// Same reasoning as the home timeline (app/(authenticated)/page.tsx):
// without a dynamic API this page would statically prerender at build
// time, baking in whatever galleries existed then.
export const dynamic = "force-dynamic";

export default async function GalleriesPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; q?: string; page?: string }>;
}) {
  // Independently re-verifies a session here (not just proxy.ts's guard),
  // same defense-in-depth every role-dependent entry point has.
  const session = await getSession();
  if (!session.role) {
    redirect("/login");
  }
  const isAuthor = session.role === "author";

  const parsedParams = parseTimelineParams(await searchParams);
  const { posts: publishedGalleries, page, totalPages, totalCount } =
    await getTimelinePosts(parsedParams, "gallery");

  const { mediaByPost: representativeMediaByPost, countByPost: mediaCountByPost } =
    await getRepresentativeMediaByPost(publishedGalleries.map((gallery) => gallery.id));

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton kind="gallery" variant="fab" />}

      <h1 className="text-2xl font-extrabold mb-5">Galleries</h1>

      <TimelineControls
        sort={parsedParams.sort}
        q={parsedParams.q}
        placeholder="Search galleries…"
      />

      {totalCount === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No galleries match "${parsedParams.q}".` : "No galleries yet."}
        </p>
      )}

      {publishedGalleries.length > 0 && (
        <ul className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {publishedGalleries.map((gallery) => {
            const media = representativeMediaByPost.get(gallery.id);
            return (
              <li key={gallery.id}>
                <Link
                  href={`/galleries/${gallery.id}`}
                  className="group block"
                >
                  <div
                    className={cn(
                      "relative aspect-square rounded-2xl overflow-hidden mb-2",
                      gallery.pinnedAt && "ring-2 ring-brand",
                    )}
                  >
                    {media?.type === "photo" ? (
                      <PostImage
                        src={media.thumbUrl ?? media.blobUrl}
                        sizes="(max-width: 768px) 50vw, 33vw"
                      />
                    ) : media?.type === "video" ? (
                      <VideoStill
                        youtubeId={media.youtubeId}
                        seed={gallery.id}
                        sizes="(max-width: 768px) 50vw, 33vw"
                      />
                    ) : (
                      <div
                        className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(gallery.id)}`}
                      />
                    )}
                    {gallery.pinnedAt && <PinBadge />}
                    <MediaCountBadge count={mediaCountByPost.get(gallery.id) ?? 0} />
                  </div>
                  <p className="font-display font-bold text-lg leading-snug line-clamp-2 text-pretty group-hover:text-brand-dark transition-colors">
                    {gallery.title}
                  </p>
                  <p className="text-sm text-subtle">
                    {gallery.publishedAt && formatDate(gallery.publishedAt)}
                  </p>
                  {gallery.searchSnippet && parsedParams.q && (
                    <SearchSnippet snippet={gallery.searchSnippet} query={parsedParams.q} />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        sort={parsedParams.sort}
        q={parsedParams.q}
        basePath="/galleries"
      />
    </main>
  );
}
