import { requireAuthor } from "@/lib/require-author";
import NewPostForm from "./NewPostForm";

export default async function NewPostPage() {
  await requireAuthor();

  return (
    <main className="mx-auto max-w-lg w-full px-4 md:px-6 py-8 md:py-12">
      <h1 className="text-2xl font-extrabold mb-6">New post</h1>
      <NewPostForm />
    </main>
  );
}
