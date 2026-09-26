"use client";

// Last-resort boundary for when the root layout itself fails. It replaces
// the whole document, so it can't rely on globals.css or the site's fonts:
// styling is inline and self-contained.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "4rem 1rem",
          textAlign: "center",
          background: "#f4f7fb",
          color: "#1b2430",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <title>Maintenance</title>
        <p style={{ fontSize: "3.5rem", margin: "0 0 1rem" }} aria-hidden>
          🛠️
        </p>
        <h1 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0 0 0.5rem" }}>
          Sorry! Maintenance going on right now
        </h1>
        <p style={{ color: "#5b6b7c", margin: "0 0 1.5rem" }}>
          Please come back a little later.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            background: "none",
            border: 0,
            color: "#2e6fde",
            font: "inherit",
            fontWeight: 600,
            textDecoration: "underline",
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
