"use client";

import type { JSONContent } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";
import { saveBodyAction } from "@/app/actions/documents";
import { Autosave, type AutosaveStatus, type SaveReply } from "@/lib/autosave";

const FATAL = new Set(["unavailable", "forbidden", "unauthenticated"]);

/** Binds the Autosave state machine to a document, the page lifecycle and a Server Action. */
export function useAutosave(documentId: string, initialRevision: number) {
  const [status, setStatus] = useState<AutosaveStatus>({ state: "saved", at: null });
  const controller = useRef<Autosave<JSONContent> | null>(null);

  useEffect(() => {
    const autosave = new Autosave<JSONContent>({
      revision: initialRevision,
      onStatus: setStatus,
      save: async (body, baseRevision): Promise<SaveReply> => {
        const result = await saveBodyAction(documentId, JSON.stringify(body), baseRevision);
        if (result.ok) {
          return result.data.status === "saved"
            ? { kind: "saved", revision: result.data.revision }
            : { kind: "conflict", revision: result.data.revision, editedBy: result.data.editedBy };
        }
        return { kind: "rejected", message: result.message, fatal: FATAL.has(result.code) };
      },
    });
    controller.current = autosave;

    const onHide = () => {
      if (document.visibilityState === "hidden") void autosave.flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!autosave.hasUnsavedChanges) return;
      void autosave.flush();
      event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (controller.current === autosave) controller.current = null;
      // Leaving the page inside the app: send whatever is pending, then stop.
      void autosave.flush().finally(() => autosave.dispose());
    };
    // initialRevision is only the starting point; later revisions live in the controller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  return { status, controller };
}
