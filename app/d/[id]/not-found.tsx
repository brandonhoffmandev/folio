import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { buttonStyles } from "@/components/ui/primitives";

export default function DocumentUnavailable() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <FileQuestion className="mx-auto size-10 text-stone-400" aria-hidden />
        <h1 className="text-xl font-semibold">This document isn&apos;t available</h1>
        <p className="text-sm text-stone-600">
          It may have been deleted, or it hasn&apos;t been shared with you. If you were sent a link, ask the owner to
          share it with your account.
        </p>
        <Link href="/" className={buttonStyles.primary}>
          Back to my documents
        </Link>
      </div>
    </main>
  );
}
