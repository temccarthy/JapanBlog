ALTER TABLE "photos" ALTER COLUMN "blob_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ALTER COLUMN "content_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_source_url_unique" UNIQUE("source_url");--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_blob_xor_source" CHECK (("photos"."blob_url" IS NULL) <> ("photos"."source_url" IS NULL));--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_hash_iff_blob" CHECK (("photos"."content_hash" IS NULL) = ("photos"."blob_url" IS NULL));