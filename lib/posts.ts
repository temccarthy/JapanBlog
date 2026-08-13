import { asc, eq, inArray } from "drizzle-orm";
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

// One query for every listed post's photos, ordered by position — the
// first occurrence per postId encountered below is the lowest-position
// one, so photoByPost gives each post its "cover" photo without an N+1
// query per post. Shared by the timeline and admin list, which both
// render a representative thumbnail per post.
export async function getRepresentativePhotosByPost(postIds: string[]) {
  const allPhotos = postIds.length
    ? await db
        .select()
        .from(photos)
        .where(inArray(photos.postId, postIds))
        .orderBy(asc(photos.position))
    : [];

  const photoByPost = new Map<string, (typeof allPhotos)[number]>();
  const countByPost = new Map<string, number>();
  for (const photo of allPhotos) {
    if (!photoByPost.has(photo.postId)) {
      photoByPost.set(photo.postId, photo);
    }
    countByPost.set(photo.postId, (countByPost.get(photo.postId) ?? 0) + 1);
  }

  return { photoByPost, countByPost };
}
