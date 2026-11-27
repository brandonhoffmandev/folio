"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { importDocumentAction } from "@/app/actions/documents";
import { buttonStyles } from "@/components/ui/primitives";
import { IMPORT_ACCEPT, IMPORT_EXTENSIONS, IMPORT_HINT, IMPORT_MAX_BYTES } from "@/lib/limits";

export const IMPORT_NOTICE_KEY = (id: string) => `folio:import-notices:${id}`;

/** Client-side pre-check so oversized or unsupported files fail instantly, before the upload. */
function precheck(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext))) return `Folio can import ${IMPORT_HINT}.`;
  if (file.size > IMPORT_MAX_BYTES) return "Files can be at most 3 MB.";
  if (file.size === 0) return "That file is empty.";
  return null;
}

function useImport() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function importFile(file: File) {
    setError(null);
    const problem = precheck(file);
    if (problem) return setError(problem);
    const form = new FormData();
    form.set("file", file);
    startTransition(async () => {
      try {
        const result = await importDocumentAction(form);
        if (!result.ok) return setError(result.message);
        if (result.data.notices.length) {
          sessionStorage.setItem(IMPORT_NOTICE_KEY(result.data.id), JSON.stringify(result.data.notices));
        }
        router.push(`/d/${result.data.id}`);
      } catch {
        setError("The upload didn't go through. Check your connection and try again.");
      }
    });
  }

  return { importFile, pending, error, clearError: () => setError(null) };
}

export function ImportButton({ className = "" }: { className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { importFile, pending, error, clearError } = useImport();
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        className={`${buttonStyles.secondary} w-full`}
        title={`Import ${IMPORT_HINT}`}
      >
        <Upload className="size-4" aria-hidden />
        {pending ? "Importing…" : "Import file"}
      </button>
      <input
        ref={input}
        type="file"
        accept={IMPORT_ACCEPT}
        className="sr-only"
        aria-label="Import a file"
        data-testid="sidebar-import-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) importFile(file);
        }}
      />
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
          {error}{" "}
          <button type="button" onClick={clearError} className="underline">
            Dismiss
          </button>
        </p>
      )}
    </div>
  );
}

export function ImportDropzone() {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { importFile, pending, error } = useImport();

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) importFile(file);
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-6 text-center transition sm:flex-row sm:gap-4 sm:text-left ${
          over ? "border-brand-500 bg-brand-50" : "border-stone-300 bg-white/60"
        }`}
      >
        <Upload className="size-5 text-stone-500" aria-hidden />
        <p className="text-sm text-stone-600">
          {pending ? (
            "Converting your file…"
          ) : (
            <>
              Drop a file here or{" "}
              <button
                type="button"
                onClick={() => input.current?.click()}
                className="font-medium text-brand-700 underline"
              >
                browse
              </button>{" "}
              to turn it into a new document. <span className="text-stone-500">{IMPORT_HINT}.</span>
            </>
          )}
        </p>
        <input
          ref={input}
          type="file"
          accept={IMPORT_ACCEPT}
          className="sr-only"
          aria-label="Choose a file to import"
          data-testid="dropzone-import-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) importFile(file);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
