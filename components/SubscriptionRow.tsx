"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  adminUpdateSubscription,
  adminDeleteSubscription,
  adminSendTestEmail,
  adminGetTestEmailStatus,
  type AdminSubscriptionState,
} from "@/lib/actions/subscriptions";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import OverflowMenu from "@/components/OverflowMenu";
import { cn } from "@/lib/cn";
import { describeEmailStatus } from "@/lib/email-status";

const initialState: AdminSubscriptionState = {};

const menuItemClass =
  "block w-full text-left whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors hover:bg-hover";

// What the row shows under itself after a test send. Held only in this
// component, so a reload clears it (021-test-emails spec §5).
interface TestEmailState {
  emailId?: string;
  status?: string;
  error?: string;
  checking: boolean;
}

// Resend takes a moment to report a first status; one automatic check this
// long after sending usually catches "Delivered" (plan §4).
const AUTO_CHECK_DELAY_MS = 3000;

export default function SubscriptionRow({
  id,
  email,
  frequency,
  confirmed,
  canSendTest,
}: {
  id: string;
  email: string;
  frequency: string;
  confirmed: boolean;
  canSendTest: boolean;
}) {
  const boundUpdate = adminUpdateSubscription.bind(null, id);
  const [state, formAction, pending] = useActionState(boundUpdate, initialState);
  const [test, setTest] = useState<TestEmailState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function checkStatus(emailId: string) {
    setTest((t) => ({ ...t, emailId, checking: true }));
    const result = await adminGetTestEmailStatus(emailId);
    setTest(
      "error" in result
        ? { emailId, error: result.error, checking: false }
        : { emailId, status: result.status, checking: false },
    );
  }

  async function sendTest() {
    clearTimeout(timer.current);
    setTest({ checking: true });
    const result = await adminSendTestEmail(id);
    if ("error" in result) {
      setTest({ error: result.error, checking: false });
      return;
    }
    timer.current = setTimeout(() => checkStatus(result.emailId), AUTO_CHECK_DELAY_MS);
    setTest({ emailId: result.emailId, checking: true });
  }

  const described = test?.status ? describeEmailStatus(test.status) : null;

  return (
    // Below sm the form is display:contents so its fields and the Delete
    // form wrap together in this row: Save and Delete share the last line.
    <li className="flex flex-wrap sm:items-center gap-2 sm:gap-4 px-4 py-3.5 border-b border-line last:border-b-0">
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
      <OverflowMenu label={`Actions for ${email}`}>
        <button
          type="button"
          role="menuitem"
          disabled={!canSendTest}
          onClick={sendTest}
          className={cn(
            menuItemClass,
            "text-ink disabled:text-subtle disabled:hover:bg-transparent",
          )}
        >
          Send test email
        </button>
        {!canSendTest && (
          <p className="px-3 pb-2 text-xs text-subtle">Publish something first</p>
        )}
        <form action={adminDeleteSubscription.bind(null, id)}>
          <button
            type="submit"
            role="menuitem"
            className={cn(menuItemClass, "text-danger font-bold")}
          >
            Delete
          </button>
        </form>
      </OverflowMenu>
      {test && (
        <p className="basis-full text-xs text-subtle -mt-1" aria-live="polite">
          Test email:{" "}
          {test.error ? (
            <span className="font-bold text-danger">{test.error}</span>
          ) : described ? (
            <span
              className={cn(
                "font-bold",
                described.tone === "success" && "text-success",
                described.tone === "danger" && "text-danger",
              )}
            >
              {described.label}
            </span>
          ) : (
            <span className="font-bold">Sending…</span>
          )}
          {test.emailId && !test.checking && (
            <button
              type="button"
              onClick={() => checkStatus(test.emailId!)}
              className="ml-2 underline"
            >
              Check again
            </button>
          )}
          {test.emailId && test.checking && described && (
            <span className="ml-2">Checking…</span>
          )}
        </p>
      )}
    </li>
  );
}
