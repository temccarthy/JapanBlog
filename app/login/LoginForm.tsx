"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { login, type LoginState } from "@/lib/actions/auth";
import { cn } from "@/lib/cn";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import { LockIcon, EyeIcon, EyeOffIcon } from "@/components/icons";

const initialState: LoginState = {};

export default function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(login, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Focus the field on a computer, but not on a phone: there it would open
  // the on-screen keyboard over half the page before anyone has read it.
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) {
      passwordRef.current?.focus();
    }
  }, []);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />

      <label
        className={cn(
          "flex items-center gap-3 rounded-xl border-2 px-4 py-3",
          state.error ? "border-red-300" : "border-line focus-within:border-brand",
        )}
      >
        <LockIcon className="size-5 text-subtle shrink-0" />
        <span className="sr-only">Password</span>
        <input
          ref={passwordRef}
          type={showPassword ? "text" : "password"}
          name="password"
          required
          autoComplete="current-password"
          placeholder="Password"
          className="flex-1 min-w-0 outline-none placeholder:text-subtle"
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="text-subtle shrink-0"
        >
          {showPassword ? (
            <EyeOffIcon className="size-5" />
          ) : (
            <EyeIcon className="size-5" />
          )}
        </button>
      </label>

      <FormError message={state.error} />

      <Button type="submit" disabled={pending} fullWidth className="mt-1">
        {pending ? "Entering…" : "Enter"}
      </Button>
    </form>
  );
}
