"use client";

import { FileText, Inbox, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const LINKS = [
  { view: "all", label: "All documents", icon: FileText },
  { view: "owned", label: "Owned by me", icon: UserRound },
  { view: "shared", label: "Shared with me", icon: Inbox },
] as const;

export function SidebarNav() {
  const pathname = usePathname();
  const params = useSearchParams();
  const active = pathname === "/" ? (params.get("view") ?? "all") : null;

  return (
    <nav aria-label="Documents" className="flex gap-1 overflow-x-auto md:flex-col">
      {LINKS.map(({ view, label, icon: Icon }) => (
        <Link
          key={view}
          href={view === "all" ? "/" : `/?view=${view}`}
          aria-current={active === view ? "page" : undefined}
          className="flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-stone-700 transition hover:bg-stone-200/70 aria-[current=page]:bg-brand-100 aria-[current=page]:font-medium aria-[current=page]:text-brand-900"
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
