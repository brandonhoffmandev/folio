import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { createDocumentAction } from "@/app/actions/documents";
import { ImportButton } from "@/components/documents/ImportControls";
import { SidebarNav } from "@/components/documents/SidebarNav";
import { Avatar, buttonStyles, FolioMark } from "@/components/ui/primitives";
import { viewerOrRedirect } from "@/lib/auth/session";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const viewer = await viewerOrRedirect();

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-stone-200 bg-stone-50 p-4 md:sticky md:top-0 md:h-dvh md:w-64 md:border-r md:border-b-0">
        <Link href="/" className="flex items-center gap-2.5 px-1">
          <FolioMark />
          <span className="text-lg font-semibold tracking-tight">Folio</span>
        </Link>

        <div className="flex gap-2 md:flex-col">
          <form action={createDocumentAction} className="flex-1">
            <button type="submit" className={`${buttonStyles.primary} w-full`}>
              New document
            </button>
          </form>
          <ImportButton className="flex-1" />
        </div>

        <Suspense>
          <SidebarNav />
        </Suspense>

        <div className="mt-auto hidden items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 md:flex">
          <Avatar name={viewer.displayName} hue={viewer.avatarHue} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{viewer.displayName}</p>
            <p className="truncate text-xs text-stone-500">{viewer.email}</p>
          </div>
          <form action={signOut}>
            <button type="submit" className={buttonStyles.ghost} aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-end gap-2 border-b border-stone-200 bg-white px-4 py-2 md:hidden">
          <span className="text-sm text-stone-600">{viewer.displayName}</span>
          <form action={signOut}>
            <button type="submit" className={buttonStyles.ghost}>
              Sign out
            </button>
          </form>
        </div>
        {children}
      </div>
    </div>
  );
}
