import type { Metadata } from "next";
import LoginForm from "./LoginForm";
import { TorriIcon } from "@/components/icons";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="min-h-screen flex flex-col md:flex-row">
      {/* Placeholder gradient stands in for a real background photo, picked later. */}
      <div className="relative flex-1 md:flex-[1.3] min-h-[45vh] md:min-h-screen bg-gradient-to-br from-[#cfe4fb] via-[#9fc7ec] to-[#6fa8dc]">
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
      </div>

      <div className="flex-1 flex items-center justify-center px-6 py-10 md:py-0">
        <div className="w-full max-w-sm">
          <div className="w-12 h-12 rounded-2xl bg-brand-tint text-brand-dark flex items-center justify-center mb-4">
            <TorriIcon className="size-6" />
          </div>
          <h1 className="text-2xl font-extrabold mb-1">Tim goes to Japan</h1>
          <p className="text-subtle mb-6 leading-snug">
            Enter the password to see the latest posts.
          </p>
          <LoginForm next={next ?? "/"} />
        </div>
      </div>
    </main>
  );
}
