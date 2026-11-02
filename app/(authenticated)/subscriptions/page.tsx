import type { Metadata } from "next";
import SubscribeForm from "@/components/SubscribeForm";
import { MailIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Subscribe",
};

export default function SubscribePage() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-8 md:py-12 grid gap-6 md:grid-cols-2 md:gap-16 md:items-start">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <div className="w-9 h-9 rounded-2xl bg-brand-tint text-brand-dark flex items-center justify-center shrink-0">
            <MailIcon className="size-5" />
          </div>
          <h1 className="text-2xl font-extrabold">Get notified of new posts</h1>
        </div>
        <p className="text-subtle leading-snug max-w-prose">
          Choose an email per post or a weekly digest — you can change this or
          unsubscribe any time from a link in every email.
        </p>
      </div>
      <SubscribeForm />
    </main>
  );
}
