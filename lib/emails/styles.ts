// Shared style tokens across lib/emails/*.tsx — kept in one place so the
// six templates read as one system rather than drifting independently.
// Colours are app/globals.css's Indigo harbour tokens (DESIGN.md).
//
// Fonts: the site's faces (Shippori Mincho titles, Zen Kaku Gothic New
// text) are named first, but emails load no web fonts. Gmail and Outlook
// ignore them anyway, and pulling them from Google Fonts would hand every
// reader's IP address to a third party each time they open an email
// (constitution: reader privacy). Apple devices fall through to Hiragino,
// which is close to the site's look; everything else falls back to
// Georgia and the system sans.
//
// Email clients render text in px, so sizes here are px, not rem: the
// DESIGN.md rem-only rule is about the site in a browser.

const mincho =
  '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", Georgia, "Times New Roman", serif';
const gothic =
  '"Zen Kaku Gothic New", "Hiragino Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const colors = {
  brand: "#2b4a78",
  ink: "#1f2328",
  subtle: "#5c5f66",
  line: "#e2e2de",
  shell: "#f3f3f1",
  surface: "#ffffff",
};

export const main = {
  backgroundColor: colors.shell,
  color: colors.ink,
  fontFamily: gothic,
  // Side padding keeps the card off the screen edge on a phone.
  padding: "32px 16px",
};

// The masthead and footer sit outside the white card, on the shell, so
// they share its width and left edge.
export const frame = {
  margin: "0 auto",
  maxWidth: "480px",
};

export const masthead = {
  color: colors.ink,
  fontFamily: mincho,
  fontSize: "17px",
  fontWeight: 600,
  letterSpacing: "-0.03em",
  lineHeight: "22px",
  margin: "0 0 14px",
  padding: "0 4px",
};

export const mastheadMark = {
  display: "inline-block",
  margin: "0 8px 0 0",
  verticalAlign: "top",
};

export const container = {
  backgroundColor: colors.surface,
  borderRadius: "16px",
  margin: "0 auto",
  maxWidth: "480px",
  padding: "32px",
};

// Grey, sentence case: indigo is kept for things to click (DESIGN.md's
// One Indigo Rule).
export const eyebrow = {
  color: colors.subtle,
  fontSize: "14px",
  fontWeight: 700,
  lineHeight: "1.4",
  margin: "0 0 6px",
};

export const heading = {
  color: colors.ink,
  fontFamily: mincho,
  fontSize: "28px",
  fontWeight: 600,
  letterSpacing: "-0.03em",
  lineHeight: "1.375",
  margin: "0 0 14px",
};

export const body = {
  color: colors.ink,
  fontSize: "17px",
  lineHeight: "1.75",
  margin: "0 0 26px",
};

export const buttonSection = {
  margin: "0",
};

export const button = {
  backgroundColor: colors.brand,
  borderRadius: "9999px",
  color: colors.surface,
  display: "inline-block",
  fontFamily: mincho,
  fontSize: "16px",
  fontWeight: 600,
  letterSpacing: "-0.03em",
  lineHeight: "1.375",
  padding: "12px 24px",
  textDecoration: "none",
};

export const photo = {
  borderRadius: "12px",
  display: "block",
  margin: "0 0 20px",
  objectFit: "cover" as const,
  width: "100%",
};

// A list entry in a digest: title, short text, an indigo link.
export const entryHeading = {
  color: colors.ink,
  fontFamily: mincho,
  fontSize: "20px",
  fontWeight: 600,
  letterSpacing: "-0.03em",
  lineHeight: "1.375",
  margin: "0 0 4px",
};

export const entryLink = {
  color: colors.brand,
  fontSize: "15px",
  fontWeight: 700,
  textDecoration: "none",
};

export const entryDivider = {
  borderTop: `1px solid ${colors.line}`,
};

// A reader's words, set off on the shell grey. No side bar and no italics:
// Zen Kaku has no italic face, and the site's comments use neither.
export const quoteBlock = {
  backgroundColor: colors.shell,
  borderRadius: "12px",
  padding: "16px 20px",
};

export const quoteText = {
  color: colors.ink,
  fontSize: "16px",
  lineHeight: "1.75",
  margin: 0,
};

export const signOffLine = {
  borderTop: `1px solid ${colors.line}`,
  fontSize: "1px",
  height: "1px",
  lineHeight: "1px",
};

export const footer = {
  color: colors.subtle,
  fontSize: "13px",
  lineHeight: "1.65",
  margin: "16px 0 0",
  padding: "0 4px",
};

export const footerLink = {
  color: colors.subtle,
  textDecoration: "underline",
};
