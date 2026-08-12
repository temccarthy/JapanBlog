"use server";

import { eq } from "drizzle-orm";
import { del } from "@vercel/blob";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";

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

  const [post] = await db
    .insert(posts)
    .values({ title: title.trim() })
    .returning({ id: posts.id });

  redirect(`/admin/posts/${post.id}/edit`);
}

export async function publishPost(id: string) {
  await requireAuthor();

  await db
    .update(posts)
    .set({ publishedAt: new Date(), updatedAt: new Date() })
    .where(eq(posts.id, id));

  revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/posts/${id}`);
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
      ...(publish ? { publishedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin");
  if (publish) {
    revalidatePath("/");
    revalidatePath(`/posts/${id}`);
  }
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
  await Promise.all(postPhotos.map((photo) => del(photo.blobUrl)));

  revalidatePath("/admin");
  revalidatePath("/");
  redirect("/admin");
}
