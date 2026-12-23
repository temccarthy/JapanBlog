import Link from "next/link";
import type { ReactNode } from "react";
import GalleryMediaGrid from "./GalleryMediaGrid";
import { buttonClasses } from "@/components/Button";
import { PencilIcon } from "@/components/icons";
import Comments from "@/components/Comments";
import DateTooltip from "@/components/DateTooltip";
import { formatDate } from "@/lib/format-date";
import type { Comment } from "@/lib/group-comments";
import type { MediaItem } from "@/lib/media";
import ShareButton from "../../posts/[id]/ShareButton";

// A gallery's default viewing experience, deliberately not PostContent's
// hero-carousel-with-overlaid-title layout — title/date/description come
// first as plain text, then every photo fills in below as a responsive
// grid (GalleryMediaGrid), reflecting that a gallery IS its photos rather
// than long-form writing with photos attached.
export default function GalleryContent({
  media,
  title,
  publishedAt,
  galleryId,
  isAuthor,
  isPublished,
  comments,
  children,
}: {
  media: MediaItem[];
  title: string;
  publishedAt: Date | null;
  galleryId: string;
  isAuthor: boolean;
  isPublished: boolean;
  comments: Comment[];
  children: ReactNode;
}) {
  return (
    <div className="px-4 md:px-6 pb-10">
      {/* Same max-w-6xl column as the grid below, so the title lines up with
          the first tile; only the description keeps a readable measure. */}
      <div className="max-w-6xl mx-auto pt-4 md:pt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-[1.75rem] md:text-4xl font-bold leading-snug text-pretty">
              {title}
            </h1>
            {publishedAt && (
              <p className="text-sm text-subtle">
                <DateTooltip date={publishedAt}>{formatDate(publishedAt)}</DateTooltip>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ShareButton title={title} />
            {isAuthor && (
              <Link
                href={`/admin/posts/${galleryId}/edit`}
                className={buttonClasses({ variant: "ghost" })}
                aria-label="Edit"
              >
                <PencilIcon className="size-[18px]" />
                <span className="hidden sm:inline">Edit</span>
              </Link>
            )}
          </div>
        </div>

        <div className="max-w-[35rem]">{children}</div>
      </div>

      <div className="max-w-6xl mx-auto mt-6">
        <GalleryMediaGrid media={media} />
      </div>

      <div className="max-w-[35rem] mx-auto">
        <div className="mt-10 border-t border-line pt-6">
          <Comments
            postId={galleryId}
            comments={comments}
            isAuthor={isAuthor}
            isPublished={isPublished}
          />
        </div>

        {!isAuthor && (
          <p className="mt-8 text-center text-sm text-subtle text-balance">
            Don&apos;t want to miss a gallery?{" "}
            <Link href="/subscriptions" className="font-semibold text-brand hover:text-brand-dark">
              Subscribe
            </Link>{" "}
            to get new galleries by email.
          </p>
        )}
      </div>
    </div>
  );
}
