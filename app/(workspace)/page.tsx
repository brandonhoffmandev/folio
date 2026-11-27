import type { Metadata } from "next";
import Link from "next/link";
import { DeleteDocumentButton } from "@/components/documents/DeleteDocumentButton";
import { ImportDropzone } from "@/components/documents/ImportControls";
import { RoleBadge } from "@/components/ui/primitives";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { viewerOrRedirect } from "@/lib/auth/session";
import { listDocuments, type DocumentListItem } from "@/lib/documents/service";

export const metadata: Metadata = { title: "Documents" };

type View = "all" | "owned" | "shared";

const HEADINGS: Record<View, { title: string; empty: string }> = {
  all: { title: "All documents", empty: "No documents yet. Create one or import a file to get started." },
  owned: { title: "Owned by me", empty: "You don't own any documents yet." },
  shared: { title: "Shared with me", empty: "Nothing has been shared with you yet." },
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const viewer = await viewerOrRedirect();
  const { view: rawView } = await searchParams;
  const view: View = rawView === "owned" || rawView === "shared" ? rawView : "all";

  const all = await listDocuments(viewer.id);
  const owned = all.filter((d) => d.role === "owner");
  const shared = all.filter((d) => d.role !== "owner");

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{HEADINGS[view].title}</h1>
        <p className="text-sm text-stone-600">
          {owned.length} owned by you · {shared.length} shared with you
        </p>
      </header>

      <ImportDropzone />

      {view === "all" ? (
        <>
          <DocumentSection title="Owned by me" testId="owned-section" items={owned} empty={HEADINGS.owned.empty} />
          <DocumentSection
            title="Shared with me"
            testId="shared-section"
            items={shared}
            empty={HEADINGS.shared.empty}
          />
        </>
      ) : (
        <DocumentSection
          testId={`${view}-section`}
          items={view === "owned" ? owned : shared}
          empty={HEADINGS[view].empty}
        />
      )}
    </main>
  );
}

function DocumentSection({
  title,
  items,
  empty,
  testId,
}: {
  title?: string;
  items: DocumentListItem[];
  empty: string;
  testId: string;
}) {
  return (
    <section aria-label={title ?? "Documents"} data-testid={testId} className="space-y-3">
      {title && <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">{title}</h2>}
      {items.length === 0 ? (
        <p className="rounded-xl border border-stone-200 bg-white px-4 py-6 text-sm text-stone-500">{empty}</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm sm:table-fixed">
            <colgroup>
              <col />
              <col className="sm:w-36" />
              <col className="sm:w-32" />
              <col className="sm:w-48 lg:w-64" />
              <col className="sm:w-14" />
            </colgroup>
            <thead className="hidden bg-stone-50 text-xs uppercase tracking-wide text-stone-500 sm:table-header-group">
              <tr>
                <th className="px-4 py-2.5 font-medium">Title</th>
                <th className="px-4 py-2.5 font-medium">Owner</th>
                <th className="px-4 py-2.5 font-medium">Your access</th>
                <th className="px-4 py-2.5 font-medium">Last edit</th>
                <th className="w-12 px-2 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((doc) => (
                <tr
                  key={doc.id}
                  className="group flex flex-wrap items-center gap-x-3 px-4 py-3 hover:bg-stone-50 sm:table-row sm:p-0"
                >
                  <td className="w-full truncate sm:w-auto sm:px-4 sm:py-3">
                    <Link
                      href={`/d/${doc.id}`}
                      className="font-medium text-stone-900 hover:text-brand-700 hover:underline"
                    >
                      {doc.title}
                    </Link>
                  </td>
                  <td className="truncate text-stone-600 sm:px-4 sm:py-3">
                    {doc.role === "owner" ? "You" : doc.ownerName}
                  </td>
                  <td className="sm:px-4 sm:py-3">
                    <RoleBadge role={doc.role} />
                  </td>
                  <td className="text-stone-500 sm:px-4 sm:py-3">
                    <TimeAgo date={doc.updatedAt} />
                    {doc.lastEditedByName && <span className="hidden lg:inline"> · {doc.lastEditedByName}</span>}
                  </td>
                  <td className="ml-auto sm:px-2 sm:py-3">
                    {doc.role === "owner" && <DeleteDocumentButton documentId={doc.id} title={doc.title} compact />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
