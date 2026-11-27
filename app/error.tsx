"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/ui/primitives";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md space-y-4 text-center">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-stone-600">
          The page couldn&apos;t load. Your saved work is safe. Try again, or go back to your documents.
        </p>
        <div className="flex justify-center gap-2">
          <button type="button" onClick={reset} className={buttonStyles.primary}>
            Try again
          </button>
          <Link href="/" className={buttonStyles.secondary}>
            My documents
          </Link>
        </div>
      </div>
    </main>
  );
}
