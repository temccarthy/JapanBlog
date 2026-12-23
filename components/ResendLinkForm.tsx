"use client";

import { useActionState } from "react";
import {
  resendManagementLink,
  type ResendLinkState,
} from "@/lib/actions/subscriptions";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

const initialState: ResendLinkState = {};

export default function ResendLinkForm() {
  const [state, formAction, pending] = useActionState(
    resendManagementLink,
    initialState,
  );

  if (state.submitted) {
    return (
      <p className="text-subtle leading-snug text-center">
        If that address is subscribed, we&apos;ve sent a fresh link to it.
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label className="flex items-center gap-3 rounded-xl border-2 border-line focus-within:border-brand px-4 py-3">
        <span className="sr-only">Email</span>
        <input
          type="email"
          name="email"
          required
          autoFocus
          placeholder="you@example.com"
          className="flex-1 min-w-0 outline-none placeholder:text-subtle"
        />
      </label>
      <FormError message={state.error} />
      <Button type="submit" disabled={pending} fullWidth>
        {pending ? "Sending…" : "Send me a link"}
      </Button>
    </form>
  );
}
