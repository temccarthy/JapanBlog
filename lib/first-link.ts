// The first http(s) link in some pasted text, so the editor's "add link"
// box accepts a share message ("look at this! https://youtu.be/…") as well
// as a bare URL. Pure and client-safe; it only finds the link — whether
// it's really a YouTube video or an image is still decided by
// parseYouTubeId and the server-side checks.

const LINK = /https?:\/\/[^\s<>"'`]+/i;
const TRAILING_PUNCTUATION = /[.,!?;:'"\]]+$/;

export function firstLink(text: string): string | null {
  const match = LINK.exec(text);
  if (!match) return null;

  let link = match[0];
  // Peel off punctuation that ends the sentence rather than the link, and
  // a closing bracket the surrounding text opened ("(https://…)") — but
  // keep one the link itself opened (a Wikipedia "…_(city)" page).
  for (;;) {
    const trimmed = link.replace(TRAILING_PUNCTUATION, "");
    if (trimmed.endsWith(")") && count(trimmed, ")") > count(trimmed, "(")) {
      link = trimmed.slice(0, -1);
    } else if (trimmed !== link) {
      link = trimmed;
    } else {
      return link;
    }
  }
}

function count(text: string, char: string): number {
  return text.split(char).length - 1;
}
