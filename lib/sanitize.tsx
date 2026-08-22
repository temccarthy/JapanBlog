import Image from "next/image";
import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { ImageIcon } from "@/components/icons";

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
 * storage time (plan.md §5). `remark-gfm` adds the GitHub-flavored
 * extensions react-markdown doesn't parse by default — `~~strikethrough~~`,
 * tables, autolinked URLs, task lists — which otherwise render as literal
 * text. `rehype-raw` parses HTML embedded in the
 * Markdown source into the tree; without it react-markdown already escapes
 * literal HTML as text, which would make rehype-sanitize's allowlist a
 * no-op. `rehype-sanitize`'s schema then strips `<script>` and all
 * event-handler attributes while keeping normal Markdown-equivalent HTML.
 *
 * No "use client" here, deliberately — this has no hooks or event handlers
 * of its own, so a Server Component caller (the post page, the About page)
 * gets it fully server-rendered: only the already-sanitized element tree
 * crosses to the browser, never the raw `body` string. A link written as
 * `[caption](photo:N)` (1-based, matching the numbered order shown in the
 * admin Photos section) renders with a `data-photo-index` marker and a
 * CSS-only (no JS) hover preview instead of a real navigating anchor;
 * actually opening the lightbox on click/Enter is wired up by a click
 * listener a level up (see components/PhotoLinkBridge.tsx) rather than an
 * onClick here, which would have forced this whole tree — and the raw body
 * that produces it — to be built client-side instead.
 */
export default function SanitizedMarkdown({
  body,
  photos,
}: {
  body: string;
  photos?: MarkdownPhoto[];
}) {
  const components: Components | undefined = photos
    ? {
        a: ({ href, children }) => (
          <PhotoLink href={href} photos={photos}>
            {children}
          </PhotoLink>
        ),
      }
    : undefined;

  return (
    <div className="markdown-body">
      <Markdown
        remarkPlugins={[remarkGfm]}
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
}: {
  href?: string;
  children?: React.ReactNode;
  photos: MarkdownPhoto[];
}) {
  const match = href?.match(PHOTO_LINK_PATTERN);
  const index = match ? Number(match[1]) - 1 : -1;
  const photo = index >= 0 ? photos[index] : undefined;

  if (match && !photo) {
    // Looks like a photo reference (photo:N) but N doesn't resolve —
    // typo'd, or written before that many photos were uploaded, or a
    // reorder since shifted the numbers. Flagged visibly rather than
    // silently rendered as a normal (broken, non-navigating) link, so the
    // author notices it instead of readers hitting a dead link.
    return (
      <span
        title={`No photo number ${index + 1} (only ${photos.length} photo${photos.length === 1 ? "" : "s"} here)`}
        className="text-red-600 underline decoration-dashed decoration-red-600/60 underline-offset-2"
      >
        {children}
      </span>
    );
  }

  if (!photo) {
    return <a href={href}>{children}</a>;
  }

  return (
    // inline, not inline-block: an inline-block box is always one atomic,
    // unbreakable unit to the surrounding line-breaking algorithm no
    // matter what's inside it — that's what was forcing a multi-word
    // caption to jump to the next line as a whole phrase instead of
    // wrapping at word boundaries like the rest of the paragraph. Plain
    // `inline` still works fine as the positioning root for the popup
    // below (relative positioning isn't limited to inline-block/block).
    <span className="group relative inline">
      {/* data-photo-index, not onClick: a click/keydown handler here
          would need this whole component to run client-side (see the
          file-level comment above for why that matters). PhotoLinkBridge
          delegates a single click/keydown listener down onto whichever of
          these markers the event actually came from. role/tabIndex are
          plain static attributes — they don't need any client JS, so
          keyboard focus still works even before hydration. A plain span,
          not <button>: every browser's UA stylesheet gives <button> its
          own default `display: inline-block`, which is just as
          atomic/unbreakable to line-wrapping as inline-block was above. */}
      <span
        role="button"
        tabIndex={0}
        data-photo-index={index}
        // select-text: buttons are non-selectable by default in every
        // browser's UA stylesheet, which broke selecting/copying a
        // paragraph that runs through one of these links.
        className="select-text cursor-pointer font-semibold text-brand underline decoration-brand/40 underline-offset-2 transition-colors hover:text-brand-dark"
      >
        {/* Signals "this opens a photo" independent of the link text —
            without it, a photo link looks like any other hyperlink, and
            readers unfamiliar with the site have no way to tell it won't
            navigate away. The icon needs no explanation to recognize. */}
        {children}
        <ImageIcon
          aria-hidden="true"
          className="inline-block size-3.5 -mt-0.5 ml-0.5 align-middle"
        />
      </span>
      {/* Shows on hover OR focus, not hover alone — there's no hover on
          touch, but tapping a tabIndex=0 element does focus it, so
          group-focus-within is what actually makes this visible on
          mobile (where PhotoLinkBridge, wired up a level above on a real
          post/gallery page, also opens the full lightbox on that same
          tap — this small popup just isn't gated out before then). The
          admin editor's own Preview tab has no PhotoLinkBridge at all
          (nothing there to open a lightbox onto), so this hover/focus
          popup is the only photo preview it gets — which is exactly why
          it can't be hidden below md the way it used to be. Pure CSS
          (group-hover/group-focus-within), so this needs no client JS. */}
      <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden -translate-x-1/2 group-hover:block group-focus-within:block">
        <Image
          src={photo.blobUrl}
          alt=""
          width={128}
          height={96}
          unoptimized
          loading="eager"
          draggable={false}
          className="w-32 h-24 rounded-lg border border-line object-cover shadow-lg"
          // maxWidth/maxHeight overrides: Tailwind Preflight's `img { max-width:
          // 100% }` computes against this popup's containing block, which
          // shrink-wraps to the trigger text — a short caption made a small
          // containing block, capping the image down well below 128px no
          // matter what `width` said. Setting width alone was never enough.
          style={{ width: 128, height: 96, maxWidth: "none", maxHeight: "none", objectFit: "cover" }}
        />
      </span>
    </span>
  );
}
