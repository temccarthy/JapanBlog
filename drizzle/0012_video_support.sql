CREATE TABLE "videos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"youtube_id" text NOT NULL,
	CONSTRAINT "videos_youtube_id_unique" UNIQUE("youtube_id")
);
--> statement-breakpoint
ALTER TABLE "post_photos" RENAME TO "post_media";
--> statement-breakpoint
ALTER TABLE "post_media" ALTER COLUMN "photo_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "post_media" ADD COLUMN "video_id" uuid;
--> statement-breakpoint
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE no action ON UPDATE no action;
