import type { Metadata } from "next";
import Image from "next/image";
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
      <div className="relative flex-1 md:flex-[1.3] min-h-[45vh] md:min-h-screen">
        <Image
          src="/relakkuma.jpg"
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, 55vw"
          className="object-cover object-center"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
      </div>

      <div className="md:flex-1 flex items-start md:items-center justify-center px-6 py-8 md:py-0">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-9 h-9 rounded-2xl bg-brand-tint text-brand-dark flex items-center justify-center shrink-0">
              <TorriIcon className="size-5" />
            </div>
            <h1 className="text-2xl font-extrabold">Tim goes to Japan!</h1>
          </div>
          <p className="text-subtle mb-6 leading-snug text-balance">
            Enter the password to see Tim&apos;s latest adventures in Japan!
          </p>
          <LoginForm next={next ?? "/"} />
        </div>
      </div>
    </main>
  );
}
