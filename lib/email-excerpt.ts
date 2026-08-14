// Plain-text excerpt for notification/digest emails — Markdown syntax
// stripped (not rendered), collapsed whitespace, truncated at a word
// boundary (003-subscriptions/plan.md §7). This only needs plain text
// out, not a render tree, so it's a regex pass rather than pulling
// react-markdown into a non-React context.
export function excerptFromMarkdown(body: string, maxLength = 200): string {
  let text = body;

  // Images first — otherwise the link regex below would turn
  // ![alt](url) into "alt", which isn't the intent. An excerpt has no use
  // for an image's alt text standing in as prose.
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, "");

  // Links — including this app's custom photo:N scheme (see
  // lib/sanitize.tsx) — keep only the visible text.
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

  // Line-anchored syntax: headings, blockquotes, list markers.
  text = text
    .split("\n")
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/^>\s?/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+\.\s+/, ""),
    )
    .join("\n");

  // Inline emphasis/code markers — strip the markers, keep the text.
  text = text
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]*)\*\*/g, "$1")
    .replace(/__([^_]*)__/g, "$1")
    .replace(/\*([^*]*)\*/g, "$1")
    .replace(/_([^_]*)_/g, "$1");

  text = text.replace(/\s+/g, " ").trim();

  if (text.length <= maxLength) return text;

  const truncated = text.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(" ");
  const cut = lastSpace > 0 ? truncated.slice(0, lastSpace) : truncated;
  return `${cut}…`;
}
