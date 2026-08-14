// Split out from lib/comments.ts (which also holds the DB query) so this
// pure validation logic can be unit-tested without pulling in lib/db —
// importing lib/db/index.ts throws at module-load time when DATABASE_URL
// isn't set, which every unit test run outside a configured environment
// hits immediately.

const NAME_MAX_LENGTH = 80;
const BODY_MAX_LENGTH = 2000;

// Strips ASCII/Latin-1 control characters other than tab and newline —
// deliberately not a Markdown/HTML pipeline (see plan.md §2): comments
// render as a plain React text node, which is what actually neutralizes
// `<script>`-style input via React's default escaping. This is a
// content-quality and abuse-resistance pass on top of that, not the XSS
// defense itself.
const CONTROL_CHARS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
const EXCESS_BLANK_LINES = /\n{3,}/g;

function cleanText(value: string): string {
  return value
    .replace(CONTROL_CHARS, "")
    .replace(EXCESS_BLANK_LINES, "\n\n")
    .trim();
}

export interface SanitizedComment {
  authorName: string;
  body: string;
}

export type SanitizeCommentResult =
  | { ok: true; value: SanitizedComment }
  | { ok: false; error: string };

export function sanitizeCommentInput(
  rawName: unknown,
  rawBody: unknown,
): SanitizeCommentResult {
  const authorName = cleanText(typeof rawName === "string" ? rawName : "");
  const body = cleanText(typeof rawBody === "string" ? rawBody : "");

  if (authorName.length === 0) {
    return { ok: false, error: "Name is required." };
  }
  if (authorName.length > NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Name must be ${NAME_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (body.length === 0) {
    return { ok: false, error: "Comment is required." };
  }
  if (body.length > BODY_MAX_LENGTH) {
    return {
      ok: false,
      error: `Comment must be ${BODY_MAX_LENGTH} characters or fewer.`,
    };
  }

  return { ok: true, value: { authorName, body } };
}
