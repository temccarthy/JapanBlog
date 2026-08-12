import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";

export async function getPostOrNotFound(id: string) {
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) {
    notFound();
  }
  return post;
}

export async function getPostPhotos(postId: string) {
  return db
    .select()
    .from(photos)
    .where(eq(photos.postId, postId))
    .orderBy(asc(photos.position));
}
