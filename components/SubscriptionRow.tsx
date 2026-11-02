"use client";

import { useActionState } from "react";
import {
  adminUpdateSubscription,
  adminDeleteSubscription,
  type AdminSubscriptionState,
} from "@/lib/actions/subscriptions";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

const initialState: AdminSubscriptionState = {};

export default function SubscriptionRow({
  id,
  email,
  frequency,
  confirmed,
}: {
  id: string;
  email: string;
  frequency: string;
  confirmed: boolean;
}) {
  const boundUpdate = adminUpdateSubscription.bind(null, id);
  const [state, formAction, pending] = useActionState(boundUpdate, initialState);

  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 py-3.5 border-b border-line last:border-b-0">
      <form
        action={formAction}
        className="flex flex-1 flex-col sm:flex-row sm:items-center gap-2 min-w-0"
      >
        <input
          type="email"
          name="email"
          defaultValue={email}
          required
          className="flex-1 min-w-0 rounded-xl border-2 border-line px-3 py-1.5 outline-none focus:border-brand"
        />
        <select
          name="frequency"
          defaultValue={frequency}
          className="sm:w-40 rounded-xl border-2 border-line px-3 py-1.5 outline-none focus:border-brand"
        >
          <option value="immediate">Every post</option>
          <option value="weekly">Weekly digest</option>
        </select>
        <span
          className={
            confirmed
              ? "rounded-full bg-mint/30 text-mint-ink text-xs font-bold shrink-0 sm:w-28 px-3 py-1 text-center"
              : "rounded-full bg-brand-tint text-subtle text-xs font-bold shrink-0 sm:w-28 px-3 py-1 text-center"
          }
        >
          {confirmed ? "Confirmed" : "Unconfirmed"}
        </span>
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <FormError message={state.error} />
      </form>
      <form action={adminDeleteSubscription.bind(null, id)}>
        <button
          type="submit"
          className="text-sm font-bold text-red-600 hover:text-red-700 transition-colors px-2"
        >
          Delete
        </button>
      </form>
    </li>
  );
}
