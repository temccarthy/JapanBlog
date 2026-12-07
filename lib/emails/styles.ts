// Shared style tokens across lib/emails/*.tsx — kept in one place so the
// six templates read as one system rather than drifting independently.
// Colors match app/globals.css's --color-brand family.
export const main = {
  backgroundColor: "#f3f3f1",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  padding: "32px 0",
};

export const container = {
  backgroundColor: "#ffffff",
  borderRadius: "16px",
  margin: "0 auto",
  maxWidth: "480px",
  padding: "32px",
};

export const eyebrow = {
  color: "#2b4a78",
  fontSize: "13px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  margin: "0 0 8px",
  textTransform: "uppercase" as const,
};

export const heading = {
  color: "#1f2328",
  fontSize: "24px",
  fontWeight: 800,
  lineHeight: "1.3",
  margin: "0 0 16px",
};

export const body = {
  color: "#1f2328",
  fontSize: "16px",
  lineHeight: "1.6",
  margin: "0 0 24px",
};

export const buttonSection = {
  margin: "0 0 24px",
};

export const button = {
  backgroundColor: "#2b4a78",
  borderRadius: "10px",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "15px",
  fontWeight: 700,
  padding: "12px 20px",
  textDecoration: "none",
};

export const hr = {
  borderColor: "#e2e2de",
  margin: "24px 0",
};

export const footer = {
  color: "#5c5f66",
  fontSize: "13px",
  lineHeight: "1.6",
  margin: 0,
};

export const footerLink = {
  color: "#5c5f66",
  textDecoration: "underline",
};

export const photo = {
  borderRadius: "12px",
  margin: "0 0 20px",
  objectFit: "cover" as const,
  width: "100%",
};
