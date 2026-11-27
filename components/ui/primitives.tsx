import type { MemberRole } from "@/lib/db/schema";
import { ROLE_LABEL } from "@/lib/documents/permissions";

export function FolioMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-brand-700" />
      <path d="M10 8h9l5 5v11a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" fill="#f5f5f4" />
      <path d="M19 8v4a1 1 0 0 0 1 1h4" className="fill-brand-200" />
      <path d="M12.5 17h7M12.5 20.5h5" className="stroke-brand-700" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({ name, hue, size = "md" }: { name: string; hue: number; size?: "sm" | "md" }) {
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      title={name}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ring-2 ring-white ${
        size === "sm" ? "size-7 text-[11px]" : "size-9 text-xs"
      }`}
      style={{ backgroundColor: `oklch(0.58 0.12 ${hue})` }}
    >
      {initials}
    </span>
  );
}

const ROLE_STYLE: Record<MemberRole, string> = {
  owner: "bg-brand-100 text-brand-800",
  editor: "bg-sky-100 text-sky-800",
  viewer: "bg-stone-200 text-stone-700",
};

export function RoleBadge({ role, label }: { role: MemberRole; label?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_STYLE[role]}`}>
      {label ?? ROLE_LABEL[role]}
    </span>
  );
}

export const buttonStyles = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 shadow-sm transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-200/70 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-50",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-60",
};
