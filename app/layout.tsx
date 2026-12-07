import type { Metadata } from "next";
import { Shippori_Mincho, Zen_Kaku_Gothic_New } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

// Reading and UI text. A Japanese-designed gothic, so Japanese place names
// (e.g. 長崎) render in the same face as the English around them; next/font
// self-hosts every unicode-range slice and only preloads the Latin one.
const zenKaku = Zen_Kaku_Gothic_New({
  variable: "--font-zen-kaku",
  weight: ["400", "500", "700"],
  subsets: ["latin"],
});

// Titles and headings only (see the h1-h3 rule and `font-display` in
// globals.css). One weight, semibold: anything bolder in the markup
// (font-bold, font-extrabold) resolves to it. Tracking is set in globals.css.
const shipporiMincho = Shippori_Mincho({
  variable: "--font-shippori-mincho",
  weight: ["600"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Tim goes to Japan",
  description: "A travel blog from Nagasaki, Japan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${zenKaku.variable} ${shipporiMincho.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
