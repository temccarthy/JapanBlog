import { CloseIcon } from "@/components/icons";

export default function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-danger">
      <CloseIcon className="size-4 shrink-0" />
      {message}
    </p>
  );
}
