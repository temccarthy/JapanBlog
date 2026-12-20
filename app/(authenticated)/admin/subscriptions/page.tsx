import type { Metadata } from "next";
import Link from "next/link";
import { requireAuthor } from "@/lib/require-author";
import { getLatestPublishedContent } from "@/lib/notifications";
import { adminListSubscriptions } from "@/lib/actions/subscriptions";
import { getOrCreateSettings } from "@/lib/notification-settings";
import { buttonClasses } from "@/components/Button";
import AddSubscriptionForm from "@/components/AddSubscriptionForm";
import SubscriptionRow from "@/components/SubscriptionRow";
import NotificationSettingsPanel from "@/components/NotificationSettingsPanel";

export const metadata: Metadata = {
  title: "Subscriptions",
};

export default async function AdminSubscriptionsPage() {
  await requireAuthor();

  const [subscriptions, settings, latest] = await Promise.all([
    adminListSubscriptions(),
    getOrCreateSettings(),
    getLatestPublishedContent(),
  ]);

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-extrabold">Subscriptions</h1>
        <Link href="/admin" className={buttonClasses({ variant: "ghost", size: "sm" })}>
          Back to posts
        </Link>
      </div>

      <section className="mb-8">
        <h2 className="text-sm font-bold text-subtle mb-2">Add someone manually</h2>
        <AddSubscriptionForm />
      </section>

      <section className="mb-8">
        {subscriptions.length === 0 ? (
          <p className="text-subtle">No subscribers yet.</p>
        ) : (
          <ul className="flex flex-col bg-surface border border-line rounded-2xl">
            {subscriptions.map((subscription) => (
              <SubscriptionRow
                key={subscription.id}
                id={subscription.id}
                email={subscription.email}
                frequency={subscription.frequency}
                confirmed={subscription.confirmedAt !== null}
                canSendTest={latest !== null}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Notification settings</h2>
        <NotificationSettingsPanel
          commentFrequency={settings.commentFrequency}
          commentDigestDay={settings.commentDigestDay}
          readerDigestDay={settings.readerDigestDay}
        />
      </section>
    </main>
  );
}
