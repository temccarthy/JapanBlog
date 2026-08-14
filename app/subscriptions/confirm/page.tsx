import type { Metadata } from "next";
import Link from "next/link";
import { confirmSubscription } from "@/lib/actions/subscriptions";
import { buttonClasses } from "@/components/Button";
import { TorriIcon } from "@/components/icons";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ConfirmSubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const confirmed = token ? await confirmSubscription(token) : false;

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm text-center">
        <div className="w-9 h-9 rounded-2xl bg-brand-tint text-brand-dark flex items-center justify-center shrink-0 mx-auto mb-4">
          <TorriIcon className="size-5" />
        </div>

        {confirmed ? (
          <>
            <h1 className="text-2xl font-extrabold mb-2">
              You&apos;re subscribed!
            </h1>
            <p className="text-subtle mb-6 leading-snug">
              You&apos;ll get an email whenever there&apos;s something new.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold mb-2">
              This link isn&apos;t valid
            </h1>
            <p className="text-subtle mb-6 leading-snug">
              It may have expired or already been used. You can subscribe
              again from the site.
            </p>
          </>
        )}

        <Link href="/" className={buttonClasses({ fullWidth: true })}>
          Back to the site
        </Link>
      </div>
    </main>
  );
}
