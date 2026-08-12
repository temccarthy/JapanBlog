import { createDraftPost } from "@/lib/actions/posts";
import Button from "@/components/Button";
import { PlusIcon } from "@/components/icons";

// A <form> submit, not a Link — createDraftPost creates a row as a side
// effect, so it has to be triggered by an explicit click (POST semantics),
// never by just visiting a GET route.
export default function NewPostButton({
  variant = "inline",
}: {
  variant?: "inline" | "fab";
}) {
  if (variant === "fab") {
    return (
      <form
        action={createDraftPost}
        className="fixed z-20 bottom-24 md:bottom-20 right-4 md:right-6"
      >
        <button
          type="submit"
          aria-label="New post"
          className="size-14 md:h-12 md:w-auto md:px-5 rounded-full bg-brand hover:bg-brand-dark transition-colors text-white shadow-lg flex items-center justify-center gap-2 font-bold"
        >
          <PlusIcon className="size-6 md:size-[18px]" />
          <span className="hidden md:inline">New post</span>
        </button>
      </form>
    );
  }

  return (
    <form action={createDraftPost}>
      <Button type="submit">
        <PlusIcon className="size-[18px]" />
        New post
      </Button>
    </form>
  );
}
