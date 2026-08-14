import type { Metadata } from "next";
import Link from "next/link";
import { getSubscriptionByToken } from "@/lib/subscriptions";
import type { SubscriptionFrequency } from "@/lib/actions/subscriptions";
import { buttonClasses } from "@/components/Button";
import ManageSubscriptionForm from "@/components/ManageSubscriptionForm";
import ResendLinkForm from "@/components/ResendLinkForm";
import { TorriIcon } from "@/components/icons";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ManageSubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; unsubscribed?: string }>;
}) {
  const { token, unsubscribed } = await searchParams;
  const subscription = token ? await getSubscriptionByToken(token) : null;

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2 mb-1">
          <div className="w-9 h-9 rounded-2xl bg-brand-tint text-brand-dark flex items-center justify-center shrink-0">
            <TorriIcon className="size-5" />
          </div>
          <h1 className="text-2xl font-extrabold">Manage your subscription</h1>
        </div>

        {unsubscribed === "1" ? (
          <div className="text-center mt-4">
            <p className="text-subtle mb-6 leading-snug">
              You&apos;ve been unsubscribed. You won&apos;t receive any more
              emails.
            </p>
            <Link href="/" className={buttonClasses({ fullWidth: true })}>
              Back to the site
            </Link>
          </div>
        ) : subscription ? (
          <ManageSubscriptionForm
            token={token as string}
            frequency={subscription.frequency as SubscriptionFrequency}
          />
        ) : (
          <div className="mt-4">
            <p className="text-subtle mb-6 leading-snug text-center">
              This link isn&apos;t valid. It may have expired, or you may
              have already unsubscribed. Enter your email below and
              we&apos;ll send you a fresh one.
            </p>
            <ResendLinkForm />
          </div>
        )}
      </div>
    </main>
  );
}
