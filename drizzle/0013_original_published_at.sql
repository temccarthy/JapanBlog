ALTER TABLE "post_media" DROP CONSTRAINT "post_photos_post_id_posts_id_fk";
--> statement-breakpoint
ALTER TABLE "post_media" DROP CONSTRAINT "post_photos_photo_id_photos_id_fk";
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "original_published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE no action ON UPDATE no action;