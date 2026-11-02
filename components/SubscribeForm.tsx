"use client";

import { useActionState } from "react";
import { subscribe, type SubscribeState } from "@/lib/actions/subscriptions";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import { cn } from "@/lib/cn";

const initialState: SubscribeState = {};

export default function SubscribeForm() {
  const [state, formAction, pending] = useActionState(subscribe, initialState);

  if (state.success) {
    return (
      <p className="text-subtle leading-snug">
        Almost there — check your inbox for a confirmation link.
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {/* Honeypot — hidden from real visitors via CSS (not type="hidden",
          which some bots specifically skip), never filled by a human. */}
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <label className="flex items-center gap-3 rounded-xl border-2 border-line focus-within:border-brand px-4 py-3">
        <span className="sr-only">Email</span>
        <input
          type="email"
          name="email"
          required
          placeholder="you@example.com"
          className="flex-1 min-w-0 outline-none placeholder:text-subtle"
        />
      </label>

      <div className="grid gap-3 md:grid-cols-2">
        <FrequencyOption
          value="immediate"
          label="Email me for every post"
          defaultChecked
        />
        <FrequencyOption value="weekly" label="Weekly digest" />
      </div>

      <FormError message={state.error} />

      <Button type="submit" disabled={pending} fullWidth className="mt-1">
        {pending ? "Subscribing…" : "Subscribe"}
      </Button>
    </form>
  );
}

function FrequencyOption({
  value,
  label,
  defaultChecked,
}: {
  value: "immediate" | "weekly";
  label: string;
  defaultChecked?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex items-center gap-3 rounded-xl border-2 px-4 py-3 cursor-pointer",
        "border-line has-[:checked]:border-brand has-[:checked]:bg-brand-tint",
      )}
    >
      <input
        type="radio"
        name="frequency"
        value={value}
        defaultChecked={defaultChecked}
        className="accent-brand"
      />
      <span className="font-semibold">{label}</span>
    </label>
  );
}
