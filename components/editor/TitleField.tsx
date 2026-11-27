"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { renameDocumentAction } from "@/app/actions/documents";
import { TITLE_MAX } from "@/lib/limits";

/** Inline title editing: saves on Enter or blur, Escape puts the old title back. */
export function TitleField({
  documentId,
  title,
  editable,
  onRenamed,
}: {
  documentId: string;
  title: string;
  editable: boolean;
  onRenamed: (title: string) => void;
}) {
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const [lastTitle, setLastTitle] = useState(title);

  // Adopt a title that changed elsewhere (e.g. after loading the latest version).
  if (title !== lastTitle) {
    setLastTitle(title);
    setDraft(title);
  }

  useEffect(() => {
    document.title = `${title} · Folio`;
  }, [title]);

  function commit() {
    const next = draft.replace(/\s+/g, " ").trim();
    if (next === title) return setDraft(title);
    startTransition(async () => {
      const result = await renameDocumentAction(documentId, next);
      if (!result.ok) {
        setError(result.message);
        setDraft(title);
        return;
      }
      setError(null);
      onRenamed(result.data.title);
    });
  }

  if (!editable) {
    return <h1 className="truncate px-2 text-lg font-semibold">{title}</h1>;
  }

  return (
    <div>
      <input
        ref={input}
        value={draft}
        maxLength={TITLE_MAX}
        aria-label="Document title"
        aria-invalid={error ? true : undefined}
        disabled={pending}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            input.current?.blur();
          } else if (e.key === "Escape") {
            setDraft(title);
            setError(null);
            requestAnimationFrame(() => input.current?.blur());
          }
        }}
        className="w-full truncate rounded-md border border-transparent bg-transparent px-2 py-0.5 text-lg font-semibold hover:border-stone-300 focus:border-brand-600 focus:bg-white focus:outline-none"
      />
      {error && (
        <p role="alert" className="px-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
