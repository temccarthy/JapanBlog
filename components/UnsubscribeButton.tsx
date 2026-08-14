"use client";

import { unsubscribeByToken } from "@/lib/actions/subscriptions";
import Button from "@/components/Button";

// Unsubscribing is easily reversible (resubscribe any time), so this gets
// a lighter confirm than DeletePostButton's — same bound-action pattern,
// worded for what actually happens here.
export default function UnsubscribeButton({ token }: { token: string }) {
  return (
    <form
      action={unsubscribeByToken.bind(null, token)}
      onSubmit={(e) => {
        if (
          !window.confirm(
            "Unsubscribe? You can always sign up again later.",
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <Button type="submit" variant="ghost" fullWidth>
        Unsubscribe
      </Button>
    </form>
  );
}
