"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { changeRoleAction, removeMemberAction, shareAction } from "@/app/actions/members";
import { Avatar, buttonStyles, RoleBadge } from "@/components/ui/primitives";
import { ROLE_LABEL, type ShareableRole } from "@/lib/documents/permissions";
import type { Member } from "@/lib/documents/service";

export function ShareDialog({
  open,
  onClose,
  documentId,
  documentTitle,
  viewerId,
  canManage,
  members,
  onMembersChange,
  onLeft,
}: {
  open: boolean;
  onClose: () => void;
  documentId: string;
  documentTitle: string;
  viewerId: string;
  canManage: boolean;
  members: Member[];
  onMembersChange: (members: Member[]) => void;
  onLeft: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareableRole>("editor");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function run(task: () => Promise<string | null>) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        const message = await task();
        if (message) setNotice(message);
      } catch {
        setError("Couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  function invite(event: React.FormEvent) {
    event.preventDefault();
    run(async () => {
      const result = await shareAction(documentId, email, role);
      if (!result.ok) {
        setError(result.message);
        return null;
      }
      onMembersChange(result.data);
      const added = result.data.find((m) => m.email === email.trim().toLowerCase());
      setEmail("");
      return added
        ? `${added.displayName} ${role === "editor" ? "can now edit" : "can now view"} this document.`
        : null;
    });
  }

  const owner = members.find((m) => m.role === "owner");

  return (
    <dialog
      ref={ref}
      onClose={() => {
        setError(null);
        setNotice(null);
        onClose();
      }}
      aria-labelledby="share-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 shadow-xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-stone-100 px-6 py-4">
        <div className="min-w-0">
          <h2 id="share-title" className="text-lg font-semibold">
            Share “{documentTitle}”
          </h2>
          <p className="text-sm text-stone-600">
            {canManage
              ? "People you add can open it from their Shared with me list."
              : `Only ${owner?.displayName ?? "the owner"} can change who has access.`}
          </p>
        </div>
        <button type="button" onClick={onClose} className={buttonStyles.ghost} aria-label="Close">
          <X className="size-4" />
        </button>
      </div>

      <div className="space-y-5 px-6 py-5">
        {canManage && (
          <form onSubmit={invite} className="space-y-2" noValidate>
            <label htmlFor="share-email" className="text-sm font-medium text-stone-700">
              Add people by email
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="share-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@folio.test"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
              />
              <select
                aria-label="Access level"
                value={role}
                onChange={(e) => setRole(e.target.value as ShareableRole)}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="editor">{ROLE_LABEL.editor}</option>
                <option value="viewer">{ROLE_LABEL.viewer}</option>
              </select>
              <button type="submit" disabled={pending || !email.trim()} className={buttonStyles.primary}>
                Share
              </button>
            </div>
            <p className="text-xs text-stone-500">
              Demo accounts: priya@folio.test, marcus@folio.test, elena@folio.test
            </p>
          </form>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">
            {notice}
          </p>
        )}

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">People with access</h3>
          <ul className="mt-2 divide-y divide-stone-100" data-testid="member-list">
            {members.map((member) => {
              const isSelf = member.userId === viewerId;
              return (
                <li key={member.userId} className="flex items-center gap-3 py-2.5">
                  <Avatar name={member.displayName} hue={member.avatarHue} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {member.displayName}
                      {isSelf && <span className="font-normal text-stone-500"> (you)</span>}
                    </p>
                    <p className="truncate text-xs text-stone-500">{member.email}</p>
                  </div>
                  {member.role === "owner" || !canManage ? (
                    <RoleBadge role={member.role} />
                  ) : (
                    <select
                      aria-label={`Access for ${member.displayName}`}
                      value={member.role}
                      disabled={pending}
                      onChange={(e) =>
                        run(async () => {
                          const result = await changeRoleAction(documentId, member.userId, e.target.value);
                          if (!result.ok) {
                            setError(result.message);
                            return null;
                          }
                          onMembersChange(result.data);
                          return `${member.displayName} ${e.target.value === "editor" ? "can now edit" : "can now only view"}.`;
                        })
                      }
                      className="rounded-md border border-stone-300 px-2 py-1 text-sm"
                    >
                      <option value="editor">{ROLE_LABEL.editor}</option>
                      <option value="viewer">{ROLE_LABEL.viewer}</option>
                    </select>
                  )}
                  {member.role !== "owner" && (canManage || isSelf) && (
                    <button
                      type="button"
                      disabled={pending}
                      className={`${buttonStyles.ghost} text-red-700 hover:bg-red-50`}
                      onClick={() =>
                        run(async () => {
                          const result = await removeMemberAction(documentId, member.userId);
                          if (!result.ok) {
                            setError(result.message);
                            return null;
                          }
                          if (isSelf) {
                            onLeft();
                            return null;
                          }
                          onMembersChange(result.data);
                          return `${member.displayName} no longer has access.`;
                        })
                      }
                    >
                      {isSelf ? "Leave" : "Remove"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
