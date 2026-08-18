ALTER TABLE "photos" DROP CONSTRAINT "photos_post_id_posts_id_fk";
--> statement-breakpoint
ALTER TABLE "photos" ALTER COLUMN "content_hash" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" DROP COLUMN "post_id";--> statement-breakpoint
ALTER TABLE "photos" DROP COLUMN "position";