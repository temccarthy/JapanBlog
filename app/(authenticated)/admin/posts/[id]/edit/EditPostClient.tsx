"use client";

import { useState } from "react";
import EditPostForm from "./EditPostForm";
import PhotoManager from "./PhotoManager";

interface Photo {
  id: string;
  blobUrl: string;
  position: number;
}

// Holds the one thing EditPostForm and PhotoManager both need: the current
// photo list. PhotoManager still owns all the actual upload/reorder/delete
// logic — it just mirrors its state up here via onPhotosChange — so the
// body editor's markdown preview can resolve `[caption](photo:N)` links to
// real photos for its hover-preview thumbnails.
export default function EditPostClient({
  postId,
  title,
  body,
  publishedAt,
  photos: initialPhotos,
}: {
  postId: string;
  title: string;
  body: string;
  publishedAt: Date | null;
  photos: Photo[];
}) {
  const [photos, setPhotos] = useState(initialPhotos);

  return (
    <>
      <EditPostForm
        postId={postId}
        title={title}
        body={body}
        publishedAt={publishedAt}
        photos={photos}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos</h2>
        <PhotoManager
          key={postId}
          postId={postId}
          photos={initialPhotos}
          onPhotosChange={setPhotos}
        />
      </div>
    </>
  );
}
