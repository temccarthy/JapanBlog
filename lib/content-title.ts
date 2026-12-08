import type { Metadata } from "next";
import { getPostOrNotFound } from "@/lib/posts";
import { getSession } from "@/lib/session";
import { canViewContent } from "@/lib/content-kind";

// The browser tab/bookmark title for a post or gallery page:
// "{title} · Tim goes to Japan".
//
// Same visibility rule as the page (defense in depth, see
// lib/require-author.ts): only a signed-in viewer who may see this item
// gets its title. A draft or scheduled item a reader can't see, or the wrong
// kind, falls back to the site title (an empty object lets the root
// layout's title through), so a draft's title never leaks into a tab title.
// The page itself still 404s separately. A missing id 404s here too, via
// getPostOrNotFound, which is cached so the page doesn't query twice.
export async function contentMetadata(id: string, kind: "post" | "gallery"): Promise<Metadata> {
  const [session, item] = await Promise.all([getSession(), getPostOrNotFound(id)]);
  if (!session.role || item.kind !== kind) return {};
  if (!canViewContent(item, session.role) || item.title === "") return {};
  return { title: `${item.title} · Tim goes to Japan` };
}
