"use client";

import type { AutosaveStatus } from "@/lib/autosave";
import { TimeAgo } from "@/components/ui/TimeAgo";

export function SaveIndicator({ status, readOnly }: { status: AutosaveStatus; readOnly: boolean }) {
  if (readOnly) return <span>Read-only</span>;
  const content = (() => {
    switch (status.state) {
      case "saved":
        return status.at ? <TimeAgo date={status.at} prefix="Saved" /> : "All changes saved";
      case "pending":
        return "Unsaved changes";
      case "saving":
        return "Saving…";
      case "retrying":
        return <span className="text-amber-700">Offline. Retrying (attempt {status.attempt})…</span>;
      case "conflict":
        return <span className="font-medium text-amber-700">Not saved: newer version exists</span>;
      case "error":
        return <span className="text-red-700">Not saved: {status.message}</span>;
      case "locked":
        return <span className="text-red-700">Editing stopped</span>;
    }
  })();
  return (
    <span role="status" aria-live="polite" data-testid="save-status" data-state={status.state}>
      {content}
    </span>
  );
}
