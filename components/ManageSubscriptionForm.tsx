"use client";

import { useActionState } from "react";
import {
  updateSubscriptionByToken,
  type ManageSubscriptionState,
} from "@/lib/actions/subscriptions";
import type { SubscriptionFrequency } from "@/lib/subscription-input";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import UnsubscribeButton from "@/components/UnsubscribeButton";
import { cn } from "@/lib/cn";

const initialState: ManageSubscriptionState = {};

export default function ManageSubscriptionForm({
  token,
  frequency,
}: {
  token: string;
  frequency: SubscriptionFrequency;
}) {
  const [state, formAction, pending] = useActionState(
    updateSubscriptionByToken,
    initialState,
  );

  return (
    <div className="flex flex-col gap-4 mt-4">
      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />
        <FrequencyOption
          value="immediate"
          label="Email me for every post"
          defaultChecked={frequency === "immediate"}
        />
        <FrequencyOption
          value="weekly"
          label="Weekly digest"
          defaultChecked={frequency === "weekly"}
        />
        <FormError message={state.error} />
        {state.success && (
          <p className="text-sm font-semibold text-success">Saved.</p>
        )}
        <Button type="submit" disabled={pending} fullWidth>
          {pending ? "Saving…" : "Save preference"}
        </Button>
      </form>

      <UnsubscribeButton token={token} />
    </div>
  );
}

function FrequencyOption({
  value,
  label,
  defaultChecked,
}: {
  value: SubscriptionFrequency;
  label: string;
  defaultChecked: boolean;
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
