"use client";

import Image from "next/image";
import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";

// Extends the default allowlist so `[caption](photo:2)` links (see
// PhotoLink below) survive sanitization — rehype-sanitize otherwise
// strips any href whose scheme isn't on its safe list (http/https/mailto/
// etc.), and "photo" isn't one of those.
const schema = {
  ...defaultSchema,
  protocols: {
    ...defaultSchema.protocols,
    href: [...(defaultSchema.protocols?.href ?? []), "photo"],
  },
};

// react-markdown ALSO sanitizes URLs itself, independently of (and after)
// rehype-sanitize's own schema above — its `defaultUrlTransform` has its
// own hardcoded scheme allowlist (http/https/irc/mailto/xmpp) and blanks
// anything else, including "photo:2", down to "". Both layers have to
// know about the custom scheme or the link silently loses its href.
const PHOTO_URL_PATTERN = /^photo:\d+$/;
function urlTransform(url: string) {
  return PHOTO_URL_PATTERN.test(url) ? url : defaultUrlTransform(url);
}

export interface MarkdownPhoto {
  id: string;
  blobUrl: string;
}

/**
 * Renders author-written Markdown as sanitized HTML at render time, never
 * storage time (plan.md §5). `rehype-raw` parses HTML embedded in the
 * Markdown source into the tree; without it react-markdown already escapes
 * literal HTML as text, which would make rehype-sanitize's allowlist a
 * no-op. `rehype-sanitize`'s schema then strips `<script>` and all
 * event-handler attributes while keeping normal Markdown-equivalent HTML.
 *
 * `photos`/`onPhotoLinkClick` are optional — when given, a link written as
 * `[caption](photo:N)` (1-based, matching the numbered order shown in the
 * admin Photos section) renders as an in-page trigger with a hover preview
 * instead of a real navigating anchor. Callers that don't pass photos (the
 * About page, unit tests) get plain Markdown-equivalent link rendering.
 */
export default function SanitizedMarkdown({
  body,
  photos,
  onPhotoLinkClick,
}: {
  body: string;
  photos?: MarkdownPhoto[];
  onPhotoLinkClick?: (index: number) => void;
}) {
  const components: Components | undefined = photos
    ? {
        a: ({ href, children }) => (
          <PhotoLink href={href} photos={photos} onPhotoLinkClick={onPhotoLinkClick}>
            {children}
          </PhotoLink>
        ),
      }
    : undefined;

  return (
    <div className="markdown-body">
      <Markdown
        rehypePlugins={[rehypeRaw, [rehypeSanitize, schema]]}
        urlTransform={urlTransform}
        components={components}
      >
        {body}
      </Markdown>
    </div>
  );
}

const PHOTO_LINK_PATTERN = /^photo:(\d+)$/;

function PhotoLink({
  href,
  children,
  photos,
  onPhotoLinkClick,
}: {
  href?: string;
  children?: React.ReactNode;
  photos: MarkdownPhoto[];
  onPhotoLinkClick?: (index: number) => void;
}) {
  const match = href?.match(PHOTO_LINK_PATTERN);
  const index = match ? Number(match[1]) - 1 : -1;
  const photo = index >= 0 ? photos[index] : undefined;

  if (!photo) {
    return <a href={href}>{children}</a>;
  }

  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={() => onPhotoLinkClick?.(index)}
        className="font-semibold text-brand underline decoration-brand/40 underline-offset-2 transition-colors hover:text-brand-dark"
      >
        {children}
      </button>
      {/* Hover-only preview — there's no hover on touch, so on mobile this
          never shows and a tap goes straight to the click handler above. */}
      <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden -translate-x-1/2 md:group-hover:block">
        <Image
          src={photo.blobUrl}
          alt=""
          width={96}
          height={96}
          unoptimized
          className="size-24 rounded-lg border border-line object-cover shadow-lg"
        />
      </span>
    </span>
  );
}
