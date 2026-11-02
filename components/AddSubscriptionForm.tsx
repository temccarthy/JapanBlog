"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  adminAddSubscription,
  type AdminSubscriptionState,
} from "@/lib/actions/subscriptions";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

const initialState: AdminSubscriptionState = {};

export default function AddSubscriptionForm() {
  const [state, formAction, pending] = useActionState(
    adminAddSubscription,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const wasPending = useRef(false);

  // Same pending->not-pending transition pattern as CommentForm.tsx —
  // only clear the fields on an actual success, not a validation error
  // the author still needs to see and fix.
  useEffect(() => {
    if (wasPending.current && !pending && !state.error) {
      formRef.current?.reset();
    }
    wasPending.current = pending;
  }, [pending, state.error]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="flex flex-col sm:flex-row gap-2 sm:items-start"
    >
      <input
        type="email"
        name="email"
        required
        placeholder="you@example.com"
        className="flex-1 min-w-0 rounded-xl border-2 border-line px-3 py-2 outline-none focus:border-brand"
      />
      <select
        name="frequency"
        defaultValue="immediate"
        className="sm:w-40 rounded-xl border-2 border-line px-3 py-2 outline-none focus:border-brand"
      >
        <option value="immediate">Every post</option>
        <option value="weekly">Weekly digest</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Adding…" : "Add"}
      </Button>
      <FormError message={state.error} />
    </form>
  );
}
