import { Fragment } from "react";

// Renders a body-match excerpt (lib/posts.ts's buildSnippet) with the
// matched term bolded. Split into plain React children, not
// dangerouslySetInnerHTML — React escapes the rest by default, so this
// needs no separate sanitization step even though `query` is
// reader-triggered search input echoed back into the page.
export default function SearchSnippet({
  snippet,
  query,
  className = "text-sm text-subtle line-clamp-2 mt-0.5",
  matchClassName = "text-ink",
}: {
  snippet: string;
  query: string;
  className?: string;
  matchClassName?: string;
}) {
  const lowerSnippet = snippet.toLowerCase();
  const lowerQuery = query.toLowerCase();

  if (lowerQuery.length === 0) {
    return <p className={className}>{snippet}</p>;
  }

  const parts: { text: string; matched: boolean }[] = [];
  let cursor = 0;
  let matchAt = lowerSnippet.indexOf(lowerQuery, cursor);
  while (matchAt !== -1) {
    if (matchAt > cursor) {
      parts.push({ text: snippet.slice(cursor, matchAt), matched: false });
    }
    parts.push({
      text: snippet.slice(matchAt, matchAt + query.length),
      matched: true,
    });
    cursor = matchAt + query.length;
    matchAt = lowerSnippet.indexOf(lowerQuery, cursor);
  }
  if (cursor < snippet.length) {
    parts.push({ text: snippet.slice(cursor), matched: false });
  }

  return (
    <p className={className}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part.matched ? <strong className={matchClassName}>{part.text}</strong> : part.text}
        </Fragment>
      ))}
    </p>
  );
}
