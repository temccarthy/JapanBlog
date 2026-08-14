ALTER TABLE "comments" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
UPDATE "comments" SET "read_at" = now() WHERE "read_at" IS NULL;