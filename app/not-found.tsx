import Link from "next/link";
import { buttonStyles } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="space-y-4 text-center">
        <p className="text-sm font-semibold text-brand-700">404</p>
        <h1 className="text-2xl font-semibold">There&apos;s nothing at this address</h1>
        <Link href="/" className={buttonStyles.primary}>
          Go to my documents
        </Link>
      </div>
    </main>
  );
}
