// Pure content-kind helpers: the one place that knows a post's and a
// gallery's URLs, and who may see an item. No server imports, so client
// components and pages can use it freely (017-architecture-deepening/
// plan.md §B2).

import type { ParsedLocation } from "@/lib/location";

// A Gallery is a `posts` row like any other (kind: "gallery"), and every
// piece of the lifecycle logic (draft creation, save/publish, the
// notification claim, deletion) is identical either way except for which
// public URL to build and which notification email to send
// (010-galleries/plan.md §5). Kept as one implementation per that plan's
// — and spec §6's — call to reuse rather than duplicate.
export type ContentKind = "post" | "gallery";

// Maps the row's text `kind` to the union: "gallery" stays gallery,
// anything else is a post (what the old publicPath/listPath ternaries did).
export function toContentKind(kind: string): ContentKind {
  return kind === "gallery" ? "gallery" : "post";
}

// One edit route for both kinds — it branches display (relabeled fields,
// no Location section for a gallery), not structure (010-galleries/
// plan.md §6).
export function editPath(id: string) {
  return `/admin/posts/${id}/edit`;
}

export function publicPath(kind: ContentKind, id: string) {
  return kind === "gallery" ? `/galleries/${id}` : `/posts/${id}`;
}

export function listPath(kind: ContentKind) {
  return kind === "gallery" ? "/galleries" : "/";
}

// An unpublished item 404s for a reader and previews for the author. This
// only decides: each detail page still calls getSession() itself and passes
// the role in (defense in depth, see lib/require-author.ts).
export function canViewContent(
  item: { publishedAt: Date | null },
  role: string | undefined,
): boolean {
  return item.publishedAt !== null || role === "author";
}

export interface SaveContentState {
  error?: string;
  // What actually got saved, so the client can treat this as the new
  // "unsaved changes" baseline without a synchronizing effect — comparing
  // its own current field values against these on every render instead.
  savedTitle?: string;
  savedBody?: string;
  // The revision this save produced, which the tab's next save must send
  // back (015-edit-conflicts/plan.md §2).
  savedRevision?: number;
  // The locations that save wrote, so the client can treat them as the saved
  // baseline too (017-architecture-deepening/plan.md Part D).
  savedLocations?: ParsedLocation[];
  // The editor's own ids for those locations, in the same order, echoed back
  // so it can mark exactly which ones were stored
  // (024-architecture-deepening-2/plan.md §D2).
  savedLocationIds?: string[];
  // Set when the save was refused because the row changed since this tab
  // loaded it. Nothing was written.
  conflict?: boolean;
  // The next two come from the editor, never the server (026-offline-editing).
  // No reply came back, so whether anything was stored is unknown. Can come
  // with saved* fields, when an earlier save went through just before.
  unreachable?: boolean;
  // The site was redeployed, and this page's saves no longer reach it.
  outOfDate?: boolean;
}
