"use client";

import type { JSONContent } from "@tiptap/core";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { ArrowLeft, Download, History, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { latestBodyAction, saveAsCopyAction } from "@/app/actions/documents";
import { restoreVersionAction } from "@/app/actions/history";
import { DeleteDocumentButton } from "@/components/documents/DeleteDocumentButton";
import { IMPORT_NOTICE_KEY } from "@/components/documents/ImportControls";
import { ShareDialog } from "@/components/sharing/ShareDialog";
import { Avatar, buttonStyles, RoleBadge } from "@/components/ui/primitives";
import type { MemberRole } from "@/lib/db/schema";
import { capabilitiesFor } from "@/lib/documents/permissions";
import type { Member } from "@/lib/documents/service";
import { schemaExtensions } from "@/lib/editor/extensions";
import { HistoryPanel } from "./HistoryPanel";
import { SaveIndicator } from "./SaveIndicator";
import { TitleField } from "./TitleField";
import { Toolbar } from "./Toolbar";
import { useAutosave } from "./useAutosave";

export type DocumentScreenProps = {
  viewer: { id: string; displayName: string };
  document: {
    id: string;
    title: string;
    body: JSONContent;
    revision: number;
    role: MemberRole;
    members: Member[];
  };
};

export function DocumentScreen({ viewer, document: doc }: DocumentScreenProps) {
  const router = useRouter();
  const caps = capabilitiesFor(doc.role);
  const [title, setTitle] = useState(doc.title);
  const [members, setMembers] = useState(doc.members);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [notices, setNotices] = useState<string[]>([]);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [resolving, startResolving] = useTransition();
  const { status, controller } = useAutosave(doc.id, doc.revision);

  const editor = useEditor({
    immediatelyRender: false,
    editable: caps.edit,
    content: doc.body,
    extensions: [
      ...schemaExtensions(),
      Placeholder.configure({ placeholder: caps.edit ? "Start writing…" : "" }),
      CharacterCount,
    ],
    editorProps: {
      attributes: {
        class: "prose prose-stone max-w-none font-serif text-[1.05rem] leading-relaxed",
        "aria-label": "Document body",
        "data-testid": "editor",
      },
    },
    onUpdate: ({ editor: e, transaction }) => {
      if (transaction.docChanged) controller.current?.change(e.getJSON());
    },
  });

  const words = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? ((e.storage.characterCount?.words?.() as number | undefined) ?? 0) : 0),
  });

  // Viewers and people who lost access get a read-only editor.
  const locked = status.state === "locked";
  useEffect(() => {
    if (editor && locked) editor.setEditable(false, false);
  }, [editor, locked]);

  // Import notices are handed over from the dashboard through sessionStorage.
  useEffect(() => {
    const key = IMPORT_NOTICE_KEY(doc.id);
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    try {
      const parsed = JSON.parse(raw) as string[];
      queueMicrotask(() => setNotices(parsed));
    } catch {
      /* ignore malformed */
    }
  }, [doc.id]);

  // Back/forward navigation can restore an old render of this page. Make sure
  // we start from the server's latest revision before the first edit.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    latestBodyAction(doc.id).then((result) => {
      if (cancelled || !result.ok) return;
      const autosave = controller.current;
      if (!autosave || autosave.hasUnsavedChanges || result.data.revision === autosave.baseRevision) return;
      editor.commands.setContent(result.data.body, { emitUpdate: false });
      autosave.adopt(result.data.revision);
    });
    return () => {
      cancelled = true;
    };
  }, [editor, doc.id, controller]);

  // Cmd/Ctrl+S saves immediately instead of opening the browser's save dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void controller.current?.flush();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [controller]);

  useEffect(() => {
    if (status.state === "saved" && status.at) queueMicrotask(() => setHistoryKey((k) => k + 1));
  }, [status]);

  function loadLatest() {
    setConflictError(null);
    startResolving(async () => {
      const result = await latestBodyAction(doc.id);
      if (!result.ok) return setConflictError(result.message);
      editor?.commands.setContent(result.data.body, { emitUpdate: false });
      setTitle(result.data.title);
      controller.current?.adopt(result.data.revision);
    });
  }

  function saveMineAsCopy() {
    if (!editor) return;
    setConflictError(null);
    startResolving(async () => {
      const result = await saveAsCopyAction(doc.id, JSON.stringify(editor.getJSON()));
      if (!result.ok) return setConflictError(result.message);
      controller.current?.dispose();
      router.push(`/d/${result.data.id}`);
    });
  }

  async function restore(versionId: string): Promise<string | null> {
    const autosave = controller.current;
    if (!editor || !autosave) return "The editor isn't ready yet.";
    await autosave.flush();
    if (autosave.pausedBy === "conflict") return "Resolve the editing conflict first.";
    const result = await restoreVersionAction(doc.id, versionId);
    if (!result.ok) return result.message;
    editor.commands.setContent(result.data.body, { emitUpdate: false });
    autosave.adopt(result.data.revision);
    return null;
  }

  const owner = members.find((m) => m.role === "owner");
  const others = members.filter((m) => m.userId !== viewer.id);

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-100/90 backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <Link href="/" className={buttonStyles.ghost} aria-label="Back to documents" title="Back to documents">
              <ArrowLeft className="size-4" />
            </Link>
            <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
              <TitleField documentId={doc.id} title={title} editable={caps.rename && !locked} onRenamed={setTitle} />
              <div className="flex flex-wrap items-center gap-2 px-2 text-xs text-stone-500">
                <RoleBadge role={doc.role} label={doc.role === "owner" ? "You own this" : undefined} />
                {doc.role !== "owner" && owner && <span>Owned by {owner.displayName}</span>}
                <span aria-hidden className="hidden sm:inline">
                  ·
                </span>
                <SaveIndicator status={status} readOnly={!caps.edit} />
              </div>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <div className="mr-1 hidden -space-x-2 sm:flex">
                {others.slice(0, 4).map((m) => (
                  <Avatar key={m.userId} name={`${m.displayName} (${m.role})`} hue={m.avatarHue} size="sm" />
                ))}
              </div>
              <button type="button" className={buttonStyles.secondary} onClick={() => setHistoryOpen((v) => !v)}>
                <History className="size-4" aria-hidden />
                <span className="hidden sm:inline">History</span>
              </button>
              <a href={`/d/${doc.id}/export`} className={buttonStyles.secondary} title="Download as Markdown">
                <Download className="size-4" aria-hidden />
                <span className="hidden sm:inline">.md</span>
              </a>
              <button type="button" className={buttonStyles.primary} onClick={() => setShareOpen(true)}>
                <Users className="size-4" aria-hidden />
                Share
              </button>
              {caps.delete && (
                <DeleteDocumentButton documentId={doc.id} title={title} compact onDeleted={() => router.push("/")} />
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-3 px-4 pt-4 pb-16">
          {status.state === "conflict" && (
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-medium">
                {status.editedBy ?? "Someone"} saved a newer version while you were editing. Your latest changes
                haven&apos;t been saved.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={buttonStyles.secondary} onClick={loadLatest} disabled={resolving}>
                  Load their version
                </button>
                <button type="button" className={buttonStyles.primary} onClick={saveMineAsCopy} disabled={resolving}>
                  Save mine as a copy
                </button>
              </div>
              {conflictError && <p className="mt-2 text-red-700">{conflictError}</p>}
            </div>
          )}
          {locked && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {status.message} The editor is now read-only.{" "}
              <Link href="/" className="font-medium underline">
                Back to documents
              </Link>
            </div>
          )}
          {!caps.edit && (
            <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-600">
              You can view this document. Ask {owner?.displayName ?? "the owner"} if you need to edit it.
            </div>
          )}
          {notices.length > 0 && (
            <div
              role="status"
              className="flex items-start justify-between gap-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
            >
              <ul className="list-disc space-y-0.5 pl-4">
                {notices.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <button type="button" className="text-sky-800 underline" onClick={() => setNotices([])}>
                Dismiss
              </button>
            </div>
          )}

          {editor && caps.edit && !locked && (
            <div className="z-[5] sm:sticky sm:top-[4.75rem]">
              <Toolbar editor={editor} />
            </div>
          )}

          <article className="folio-page mx-auto min-h-[70vh] max-w-[52rem] rounded-sm bg-white px-6 py-10 shadow-[0_1px_3px_rgb(0_0_0/0.08),0_8px_24px_-12px_rgb(0_0_0/0.15)] sm:px-16 sm:py-14">
            <EditorContent editor={editor} />
          </article>
          <p className="text-center text-xs text-stone-500">
            {words} {words === 1 ? "word" : "words"}
          </p>
        </main>
      </div>

      {historyOpen && (
        <HistoryPanel
          documentId={doc.id}
          canRestore={caps.restore && !locked}
          refreshKey={historyKey}
          onRestore={restore}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        documentId={doc.id}
        documentTitle={title}
        viewerId={viewer.id}
        canManage={caps.manageMembers}
        members={members}
        onMembersChange={setMembers}
        onLeft={() => router.push("/?view=shared")}
      />
    </div>
  );
}
