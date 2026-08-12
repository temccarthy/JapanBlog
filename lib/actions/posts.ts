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

export interface UpdatePostState {
  error?: string;
}

export async function updatePost(
  id: string,
  _prevState: UpdatePostState,
  formData: FormData,
): Promise<UpdatePostState> {
  await requireAuthor();

  const title = formData.get("title");
  const body = formData.get("body");
  if (typeof title !== "string" || title.trim().length === 0) {
    return { error: "Title is required." };
  }

  await db
    .update(posts)
    .set({
      title: title.trim(),
      body: typeof body === "string" ? body : "",
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin");
  return {};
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

export interface SaveAndPublishState {
  error?: string;
}

// Distinct from publishPost (used by the admin list's bare "Publish"
// button, which has no title/body fields to submit). This one is for the
// edit page's Publish button, sharing EditPostForm's own <form> — without
// it, "Publish" would submit its own empty form and silently discard
// whatever title/body text hadn't been Saved yet.
export async function saveAndPublishPost(
  id: string,
  _prevState: SaveAndPublishState,
  formData: FormData,
): Promise<SaveAndPublishState> {
  await requireAuthor();

  const title = formData.get("title");
  const body = formData.get("body");
  if (typeof title !== "string" || title.trim().length === 0) {
    return { error: "Title is required." };
  }

  await db
    .update(posts)
    .set({
      title: title.trim(),
      body: typeof body === "string" ? body : "",
      publishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(posts.id, id));

  revalidatePath(`/admin/posts/${id}/edit`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/posts/${id}`);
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
