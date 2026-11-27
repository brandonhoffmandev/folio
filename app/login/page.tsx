import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentViewer } from "@/lib/auth/session";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/db/seed";
import { FolioMark } from "@/components/ui/primitives";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

const DEMO_HINTS: Record<string, string> = {
  "priya@folio.test": "Owns the product brief, shared with Marcus (edit) and Elena (view).",
  "marcus@folio.test": "Can edit Priya's brief. Owns the sprint retro.",
  "elena@folio.test": "Read-only on the brief. Owns a private doc nobody else can open.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentViewer()) redirect(next?.startsWith("/") ? next : "/");

  const demoAccounts = DEMO_USERS.map((u) => ({
    email: u.email,
    displayName: u.displayName,
    avatarHue: u.avatarHue,
    hint: DEMO_HINTS[u.email] ?? "",
  }));

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between bg-brand-900 p-12 text-brand-50 lg:flex">
        <div className="flex items-center gap-3">
          <FolioMark className="size-9" />
          <span className="text-xl font-semibold tracking-tight">Folio</span>
        </div>
        <div className="max-w-md space-y-4">
          <p className="font-serif text-4xl leading-tight">Write it down once. Share it with the people who need it.</p>
          <p className="text-brand-200">
            Rich-text documents with autosave, sharing by role, Word and Markdown import, and a full version history.
          </p>
        </div>
        <p className="text-sm text-brand-200/80">Internal preview build</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm space-y-8">
          <div className="flex items-center gap-3 lg:hidden">
            <FolioMark />
            <span className="text-lg font-semibold">Folio</span>
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="mt-1 text-sm text-stone-600">Pick a demo account below to fill in the form.</p>
          </div>
          <SignInForm next={next ?? ""} demoAccounts={demoAccounts} demoPassword={DEMO_PASSWORD} />
        </div>
      </section>
    </main>
  );
}
