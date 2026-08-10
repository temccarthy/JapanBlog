import { requireAuthor } from "@/lib/require-author";
import NewPostForm from "./NewPostForm";

export default async function NewPostPage() {
  await requireAuthor();

  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <h1 className="text-xl font-semibold mb-6">New post</h1>
      <NewPostForm />
    </main>
  );
}
