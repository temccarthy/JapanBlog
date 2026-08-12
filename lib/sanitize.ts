import { createElement } from "react";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";

/**
 * Renders author-written Markdown as sanitized HTML at render time, never
 * storage time (plan.md §5). `rehype-raw` parses HTML embedded in the
 * Markdown source into the tree; without it react-markdown already escapes
 * literal HTML as text, which would make rehype-sanitize's allowlist a
 * no-op. `rehype-sanitize`'s default schema then strips `<script>` and all
 * event-handler attributes while keeping normal Markdown-equivalent HTML.
 */
export default function SanitizedMarkdown({ body }: { body: string }) {
  return createElement(
    "div",
    { className: "markdown-body" },
    createElement(
      Markdown,
      { rehypePlugins: [rehypeRaw, rehypeSanitize] },
      body,
    ),
  );
}
