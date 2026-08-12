"use server";

import { eq, sql } from "drizzle-orm";
import { del } from "@vercel/blob";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";

// Always revalidates all four — a Save on an already-published post's
// title/body still needs "/" and "/posts/{id}" refreshed even though this
// particular submission's intent isn't "publish", so there's no cheap way
// to know from the call site alone whether the public paths can be
// skipped. revalidatePath is a lightweight cache-tag invalidation, so
// paying for a few unnecessary calls costs less than getting this wrong.
function revalidatePostPaths(id: string) {
  revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/posts/${id}`);
}

export interface CreatePostState {
  error?: string;
}

export async function createPost(
  _prevState: CreatePostState,
  formData: FormData,
): Promise<CreatePostState> {
  await requireAuthor();

  const title = formData.get("title");
  if (typeof title !== "string" || title.trim().length === 0) {
    return { error: "Title is required." };
  }
  const body = formData.get("body");

  const [post] = await db
    .insert(posts)
    .values({ title: title.trim(), body: typeof body === "string" ? body : "" })
    .returning({ id: posts.id });

  // Photos can only be attached to a post that already exists (upload path
  // and the photos table's FK both need a real postId) — that's the one
  // piece that still can't join title/body on this first screen. Landing on
  // the edit page immediately after means it's a one-click follow-up, not a
  // separate flow to go find.
  redirect(`/admin/posts/${post.id}/edit`);
}

export async function publishPost(id: string) {
  await requireAuthor();

  // COALESCE keeps an already-set publishedAt as-is — a stale tab or a
  // second click after publishing can't bump the timestamp and reorder the
  // timeline.
  await db
    .update(posts)
    .set({
      publishedAt: sql`coalesce(${posts.publishedAt}, now())`,
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidatePostPaths(id);
}

export interface SavePostState {
  error?: string;
}

// Handles both the Save and Publish buttons on the edit page, which share
// one <form> so that Publish always saves whatever title/body is currently
// typed (never just whatever was last explicitly Saved). Which button was
// clicked comes through as formData's "intent" field (set via each
// button's name/value), not a separate action per button — that keeps
// there to be exactly one useActionState/error to show, so a stale error
// from one button can't mask a later success from the other.
export async function saveOrPublishPost(
  id: string,
  _prevState: SavePostState,
  formData: FormData,
): Promise<SavePostState> {
  await requireAuthor();

  const title = formData.get("title");
  const body = formData.get("body");
  const publish = formData.get("intent") === "publish";
  if (typeof title !== "string" || title.trim().length === 0) {
    return { error: "Title is required." };
  }

  await db
    .update(posts)
    .set({
      title: title.trim(),
      body: typeof body === "string" ? body : "",
      // COALESCE: see publishPost — republishing (stale tab, double click)
      // must not reset an already-set publishedAt.
      ...(publish
        ? { publishedAt: sql`coalesce(${posts.publishedAt}, now())` }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidatePostPaths(id);
  return {};
}

export async function deletePost(id: string) {
  await requireAuthor();

  const postPhotos = await db
    .select({ blobUrl: photos.blobUrl })
    .from(photos)
    .where(eq(photos.postId, id));

  // Post row delete cascades to Photo rows (schema FK) — Blob storage has
  // no such cascade, so each blob is removed explicitly in the same action.
  await db.delete(posts).where(eq(posts.id, id));

  // allSettled, not all: the DB row (source of truth) is already gone, so
  // one blob failing to delete (transient network error, already gone)
  // should orphan that blob — not throw past revalidate/redirect and leave
  // the admin looking at an error page for a delete that actually succeeded.
  const results = await Promise.allSettled(
    postPhotos.map((photo) => del(photo.blobUrl)),
  );
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Failed to delete blob for removed post:", result.reason);
    }
  }

  revalidatePath("/admin");
  revalidatePath("/");
  redirect("/admin");
}
