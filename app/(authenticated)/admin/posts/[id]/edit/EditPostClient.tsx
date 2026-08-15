"use client";

import { useRef, useState } from "react";
import EditPostForm, { type EditPostFormHandle } from "./EditPostForm";
import PhotoManager, { type Photo } from "./PhotoManager";

// Holds the one thing EditPostForm and PhotoManager both need: the current
// photo list. PhotoManager is a fully controlled component here — it owns
// none of this state itself, just the upload/reorder/delete mutations
// against it — so the body editor's markdown preview always reads exactly
// what PhotoManager last wrote, with no separate mirrored copy to drift.
export default function EditPostClient({
  postId,
  title,
  body,
  publishedAt,
  skipNotification,
  photos: initialPhotos,
}: {
  postId: string;
  title: string;
  body: string;
  publishedAt: Date | null;
  skipNotification: boolean;
  photos: Photo[];
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const formRef = useRef<EditPostFormHandle>(null);

  return (
    <>
      <EditPostForm
        ref={formRef}
        postId={postId}
        title={title}
        body={body}
        publishedAt={publishedAt}
        skipNotification={skipNotification}
        photos={photos}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos</h2>
        <PhotoManager
          key={postId}
          postId={postId}
          photos={photos}
          setPhotos={setPhotos}
          onLinkPhoto={(photoIndex) => formRef.current?.insertPhotoLink(photoIndex)}
        />
      </div>
    </>
  );
}
