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
    // Below sm the form is display:contents so its fields and the Delete
    // form wrap together in this row: Save and Delete share the last line.
    <li className="flex flex-wrap sm:flex-nowrap sm:items-center gap-2 sm:gap-4 px-4 py-3.5 border-b border-line last:border-b-0">
      <form
        action={formAction}
        className="contents sm:flex sm:flex-1 sm:items-center sm:gap-2 sm:min-w-0"
      >
        <input
          type="email"
          name="email"
          defaultValue={email}
          required
          className="basis-full sm:basis-0 sm:flex-1 min-w-0 rounded-xl border-2 border-line px-3 py-1.5 outline-none focus:border-brand"
        />
        <select
          name="frequency"
          defaultValue={frequency}
          className="basis-full sm:basis-auto sm:w-40 rounded-xl border-2 border-line px-3 py-1.5 outline-none focus:border-brand"
        >
          <option value="immediate">Every post</option>
          <option value="weekly">Weekly digest</option>
        </select>
        <span
          className={
            confirmed
              ? "rounded-full bg-success-tint text-success text-xs font-bold basis-full sm:basis-auto shrink-0 sm:w-28 px-3 py-1 text-center"
              : "rounded-full bg-brand-tint text-subtle text-xs font-bold basis-full sm:basis-auto shrink-0 sm:w-28 px-3 py-1 text-center"
          }
        >
          {confirmed ? "Confirmed" : "Unconfirmed"}
        </span>
        <Button
          type="submit"
          variant="ghost"
          size="sm"
          disabled={pending}
          className="flex-1 sm:flex-none"
        >
          {pending ? "Saving…" : "Save"}
        </Button>
        <div className="order-last basis-full sm:order-none sm:basis-auto empty:hidden">
          <FormError message={state.error} />
        </div>
      </form>
      <form action={adminDeleteSubscription.bind(null, id)}>
        <button
          type="submit"
          className="text-sm font-bold text-danger hover:text-danger-dark transition-colors px-2"
        >
          Delete
        </button>
      </form>
    </li>
  );
}
