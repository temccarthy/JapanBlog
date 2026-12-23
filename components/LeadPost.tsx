import Link from "next/link";
import { formatDate } from "@/lib/format-date";
import DateTooltip from "@/components/DateTooltip";
import { shortLocationLabel } from "@/lib/format-location";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { buttonClasses } from "@/components/Button";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { MapPinIcon } from "@/components/icons";
import type { MediaItem } from "@/lib/media";

// The first post in the current order (newest or oldest first), leading
// the home page (specs/018 spec §5): photo, then
// date and short place, title, its opening lines and a way in. The title
// sits beside or below the photo, never on it. A post with no media shows
// its text only, with no placeholder.
export default function LeadPost({
  post,
  media,
  placeLabel,
}: {
  post: { id: string; title: string; body: string; publishedAt: Date | null };
  media: MediaItem | undefined;
  placeLabel: string | undefined;
}) {
  const place = placeLabel ? shortLocationLabel(placeLabel) : "";
  const excerpt = excerptFromMarkdown(post.body, 260);
  const href = `/posts/${post.id}`;

  return (
    <article className="grid gap-4 lg:gap-8 lg:items-center lg:grid-cols-[57fr_43fr] mb-10 md:mb-12">
      {media && (
        // The photo repeats the title's link for pointer users; keyboard and
        // screen-reader users get the title link and the button below.
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className="relative block aspect-[3/2] rounded-2xl overflow-hidden bg-hover"
        >
          {media.type === "photo" ? (
            <PostImage
              src={media.blobUrl}
              sizes="(max-width: 1024px) 100vw, 660px"
              priority
            />
          ) : (
            <VideoStill
              youtubeId={media.youtubeId}
              seed={post.id}
              sizes="(max-width: 1024px) 100vw, 660px"
              priority
            />
          )}
        </Link>
      )}
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-sm font-semibold text-subtle min-w-0">
          {post.publishedAt && (
            <DateTooltip date={post.publishedAt} className="shrink-0">
              {formatDate(post.publishedAt)}
            </DateTooltip>
          )}
          {place && (
            <>
              <MapPinIcon className="size-3.5 shrink-0 ml-1" />
              <span className="truncate">{place}</span>
            </>
          )}
        </p>
        <h2 className="mt-1 text-[1.75rem] md:text-4xl leading-snug text-pretty">
          <Link href={href} className="hover:text-brand-dark transition-colors">
            {post.title}
          </Link>
        </h2>
        {excerpt && (
          <p className="mt-2 text-subtle line-clamp-3 text-pretty">{excerpt}</p>
        )}
        <Link
          href={href}
          className={buttonClasses({ size: "sm", className: "mt-4" })}
        >
          Read the post
        </Link>
      </div>
    </article>
  );
}
