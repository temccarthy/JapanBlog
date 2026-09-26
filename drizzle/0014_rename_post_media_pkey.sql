-- 0012 renamed post_photos to post_media and 0013 renamed its foreign keys,
-- but the primary key kept its old name. Renaming the constraint also
-- renames the index that backs it. No schema change, so the snapshot is
-- unchanged.
ALTER TABLE "post_media" RENAME CONSTRAINT "post_photos_pkey" TO "post_media_pkey";
