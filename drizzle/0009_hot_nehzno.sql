CREATE TABLE "post_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" text NOT NULL,
	"photo_id" uuid NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "content_hash" text;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "kind" text DEFAULT 'post' NOT NULL;--> statement-breakpoint
ALTER TABLE "post_photos" ADD CONSTRAINT "post_photos_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_photos" ADD CONSTRAINT "post_photos_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_content_hash_unique" UNIQUE("content_hash");--> statement-breakpoint
-- Backfill post_photos 1:1 from every existing photo's legacy ownership
-- columns (010-galleries/plan.md §3 step 1). photos.post_id/position stay
-- in place until scripts/backfill-photo-hashes.ts has hashed every row and
-- a follow-up migration drops them.
INSERT INTO "post_photos" ("post_id", "photo_id", "position")
SELECT "post_id", "id", "position" FROM "photos";