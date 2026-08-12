"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "@/lib/actions/auth";
import Button from "@/components/Button";
import { LockIcon, EyeIcon, EyeOffIcon, CloseIcon } from "@/components/icons";

const initialState: LoginState = {};

export default function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(login, initialState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />

      <label
        className={[
          "flex items-center gap-3 rounded-xl border-2 px-4 py-3",
          state.error ? "border-red-300" : "border-line",
        ].join(" ")}
      >
        <LockIcon className="size-5 text-subtle shrink-0" />
        <span className="sr-only">Password</span>
        <input
          type={showPassword ? "text" : "password"}
          name="password"
          required
          autoFocus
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

      {state.error && (
        <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-red-600">
          <CloseIcon className="size-4 shrink-0" />
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending} fullWidth className="mt-1">
        {pending ? "Entering…" : "Enter"}
      </Button>
    </form>
  );
}
