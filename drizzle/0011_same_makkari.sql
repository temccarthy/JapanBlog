CREATE TABLE "post_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"location_label" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "post_locations" ADD CONSTRAINT "post_locations_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO post_locations (post_id, latitude, longitude, location_label, position)
SELECT id, latitude, longitude, location_label, 0
FROM posts
WHERE latitude IS NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" DROP COLUMN "latitude";--> statement-breakpoint
ALTER TABLE "posts" DROP COLUMN "longitude";--> statement-breakpoint
ALTER TABLE "posts" DROP COLUMN "location_label";