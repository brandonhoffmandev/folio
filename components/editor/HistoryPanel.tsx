"use client";

import type { JSONContent } from "@tiptap/core";
import { generateHTML } from "@tiptap/html";
import { History, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { getVersionAction, listVersionsAction } from "@/app/actions/history";
import { buttonStyles } from "@/components/ui/primitives";
import { schemaExtensions } from "@/lib/editor/extensions";
import { formatStamp, relativeTime } from "@/lib/format";
import type { VersionSummary } from "@/lib/documents/service";

/**
 * Side panel listing saved versions. Selecting one previews it read-only;
 * people who can edit can restore it, which becomes the newest version.
 */
export function HistoryPanel({
  documentId,
  canRestore,
  refreshKey,
  onRestore,
  onClose,
}: {
  documentId: string;
  canRestore: boolean;
  /** Bumped by the parent after saves/restores so the list refreshes. */
  refreshKey: number;
  onRestore: (versionId: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [selected, setSelected] = useState<{ id: string; body: JSONContent; savedAt: Date } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback(async () => {
    const result = await listVersionsAction(documentId);
    if (result.ok) setVersions(result.data);
    else setError(result.message);
  }, [documentId]);

  useEffect(() => {
    let cancelled = false;
    listVersionsAction(documentId).then((result) => {
      if (cancelled) return;
      if (result.ok) setVersions(result.data);
      else setError(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [documentId, refreshKey]);

  const previewHtml = useMemo(() => (selected ? generateHTML(selected.body, schemaExtensions()) : ""), [selected]);

  function preview(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await getVersionAction(documentId, id);
      if (result.ok) setSelected({ id, body: result.data.body, savedAt: result.data.savedAt });
      else setError(result.message);
    });
  }

  function restore() {
    if (!selected) return;
    setError(null);
    startTransition(async () => {
      const problem = await onRestore(selected.id);
      if (problem) return setError(problem);
      setSelected(null);
      await load();
    });
  }

  return (
    <aside
      aria-label="Version history"
      className="flex w-full flex-col border-l border-stone-200 bg-white lg:sticky lg:top-0 lg:h-dvh lg:w-[22rem]"
    >
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <History className="size-4" aria-hidden /> Version history
        </h2>
        <button type="button" onClick={onClose} className={buttonStyles.ghost} aria-label="Close history">
          <X className="size-4" />
        </button>
      </div>

      {error && (
        <p role="alert" className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {selected ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-4 py-2 text-sm">
            <button type="button" className="text-brand-700 hover:underline" onClick={() => setSelected(null)}>
              ← All versions
            </button>
            <span className="text-stone-500">{formatStamp(selected.savedAt)}</span>
          </div>
          <div className="folio-page min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div className="prose prose-sm prose-stone font-serif" dangerouslySetInnerHTML={{ __html: previewHtml }} />
          </div>
          {canRestore && (
            <div className="border-t border-stone-100 p-4">
              <button type="button" onClick={restore} disabled={pending} className={`${buttonStyles.primary} w-full`}>
                <RotateCcw className="size-4" aria-hidden />
                {pending ? "Restoring…" : "Restore this version"}
              </button>
              <p className="mt-2 text-xs text-stone-500">
                The current text stays in the history, so this can be undone.
              </p>
            </div>
          )}
        </div>
      ) : (
        <ol className="min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto" data-testid="version-list">
          {versions === null && <li className="px-4 py-3 text-sm text-stone-500">Loading…</li>}
          {versions?.map((v, index) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => preview(v.id)}
                disabled={pending}
                className="w-full px-4 py-3 text-left transition hover:bg-stone-50"
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  {relativeTime(new Date(v.savedAt))}
                  {index === 0 && (
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800">
                      Current
                    </span>
                  )}
                </span>
                <span className="block text-xs text-stone-500">
                  {v.authorName ?? "Former member"}
                  {v.restoredFrom && ` · restored the version from ${formatStamp(new Date(v.restoredFrom))}`}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
