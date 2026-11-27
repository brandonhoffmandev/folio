"use client";

import { useActionState, useRef } from "react";
import { signIn, type SignInState } from "@/app/actions/auth";
import { Avatar, buttonStyles } from "@/components/ui/primitives";

type DemoAccount = { email: string; displayName: string; avatarHue: number; hint: string };

export function SignInForm({
  next,
  demoAccounts,
  demoPassword,
}: {
  next: string;
  demoAccounts: DemoAccount[];
  demoPassword: string;
}) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, {});
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  /** Fills the form rather than signing in directly, so the real sign-in path is always the one exercised. */
  function fill(email: string) {
    if (emailRef.current) emailRef.current.value = email;
    if (passwordRef.current) passwordRef.current.value = demoPassword;
    submitRef.current?.focus();
  }

  return (
    <div className="space-y-8">
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Email</span>
          <input
            ref={emailRef}
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={state.email}
            required
            className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Password</span>
          <input
            ref={passwordRef}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
          />
        </label>
        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        )}
        <button ref={submitRef} type="submit" disabled={pending} className={`${buttonStyles.primary} w-full`}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-500">Demo accounts</h2>
        <p className="mt-1 text-xs text-stone-500">
          Click one to fill in the form. Every account uses the password{" "}
          <code className="rounded bg-stone-200 px-1 py-0.5 text-stone-700">{demoPassword}</code>.
        </p>
        <ul className="mt-3 space-y-2">
          {demoAccounts.map((account) => (
            <li key={account.email}>
              <button
                type="button"
                onClick={() => fill(account.email)}
                disabled={pending}
                className="flex w-full items-start gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left shadow-sm transition hover:border-brand-500 hover:bg-brand-50 disabled:opacity-60"
              >
                <Avatar name={account.displayName} hue={account.avatarHue} size="sm" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {account.displayName} <span className="font-normal text-stone-500">· {account.email}</span>
                  </span>
                  <span className="block text-xs text-stone-600">{account.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
