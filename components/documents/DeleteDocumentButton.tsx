"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteDocumentAction } from "@/app/actions/documents";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { buttonStyles } from "@/components/ui/primitives";

export function DeleteDocumentButton({
  documentId,
  title,
  compact = false,
  onDeleted,
}: {
  documentId: string;
  title: string;
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await deleteDocumentAction(documentId);
      if (!result.ok) return setError(result.message);
      setOpen(false);
      if (onDeleted) onDeleted();
      else router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className={compact ? `${buttonStyles.ghost} text-stone-400 hover:text-red-600` : buttonStyles.ghost}
        aria-label={`Delete “${title}”`}
        title="Delete"
      >
        <Trash2 className="size-4" aria-hidden />
        {!compact && "Delete"}
      </button>
      <ConfirmDialog
        open={open}
        title="Delete this document?"
        body={
          <>
            <strong className="font-medium text-stone-900">{title}</strong> and its version history will be deleted for
            everyone it&apos;s shared with. This can&apos;t be undone.
          </>
        }
        confirmLabel="Delete document"
        busy={pending}
        error={error}
        onConfirm={confirm}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
