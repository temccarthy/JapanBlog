// Shared style tokens across lib/emails/*.tsx — kept in one place so the
// six templates read as one system rather than drifting independently.
// Colors match app/globals.css's --color-brand family.
export const main = {
  backgroundColor: "#f4f7fb",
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
  color: "#2e6fde",
  fontSize: "13px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  margin: "0 0 8px",
  textTransform: "uppercase" as const,
};

export const heading = {
  color: "#1b2430",
  fontSize: "24px",
  fontWeight: 800,
  lineHeight: "1.3",
  margin: "0 0 16px",
};

export const body = {
  color: "#1b2430",
  fontSize: "16px",
  lineHeight: "1.6",
  margin: "0 0 24px",
};

export const buttonSection = {
  margin: "0 0 24px",
};

export const button = {
  backgroundColor: "#2e6fde",
  borderRadius: "10px",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "15px",
  fontWeight: 700,
  padding: "12px 20px",
  textDecoration: "none",
};

export const hr = {
  borderColor: "#e1e8f0",
  margin: "24px 0",
};

export const footer = {
  color: "#5b6b7c",
  fontSize: "13px",
  lineHeight: "1.6",
  margin: 0,
};

export const footerLink = {
  color: "#5b6b7c",
  textDecoration: "underline",
};

export const photo = {
  borderRadius: "12px",
  margin: "0 0 20px",
  objectFit: "cover" as const,
  width: "100%",
};
