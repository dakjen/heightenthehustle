import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { IRS_W9_URL, bestW9Status } from "@/lib/document-rules";
import { getAllUserBusinesses } from "../businesses/actions";
import { getMyDocuments } from "./actions";
import { DOCUMENT_KINDS } from "./constants";
import DocumentUploadForm from "./DocumentUploadForm";
import DocumentList from "./DocumentList";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const user = await requireUser();
  if (user.role !== "external") redirect("/dashboard/admin/documents");

  const [docs, businesses] = await Promise.all([getMyDocuments(), getAllUserBusinesses(user.id)]);
  const w9Status = bestW9Status(docs.filter((d) => d.kind === "W-9").map((d) => d.status));

  return (
    <div className="w-full max-w-4xl mx-auto">
      <header className="mb-6 hth-fade-up">
        <p className="text-[#910000] uppercase tracking-[0.3em] text-xs font-semibold mb-2">Secure Documents</p>
        <h1 className="text-5xl text-gray-900 leading-none">Your documents, kept private.</h1>
        <p className="mt-3 max-w-2xl text-lg text-gray-600">
          W-9s, pitch decks, financials and anything the team needs from you. Files are stored privately and only you and HTH staff can open them.
          W-9s, IDs and financials are limited to the few team members who handle payments, and every time one is opened it&apos;s recorded.
        </p>
      </header>

      {w9Status === "missing" && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hth-fade-up">
          <strong>Heads up:</strong> we need a W-9 on file before we can send any funding or prize money. Upload it below when you can.
        </div>
      )}
      {w9Status === "rejected" && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 hth-fade-up">
          <strong>Your W-9 needs a new copy.</strong> See the team&apos;s note under it below, then upload a corrected one.
        </div>
      )}

      {w9Status !== "verified" && (
        <details className="mb-6 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 hth-fade-up">
          <summary className="cursor-pointer font-semibold text-gray-900">How to fill in your W-9</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Download the current blank form from the{" "}
              <a href={IRS_W9_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#910000] hover:underline">IRS website</a>.
            </li>
            <li>Use the legal name and tax classification your business files taxes under. A sole proprietor can use an SSN or an EIN.</li>
            <li>Sign and date it. Unsigned forms can&apos;t be accepted.</li>
            <li>Upload it here as a PDF, or a clear photo of the whole page.</li>
          </ol>
          <p className="mt-2 text-gray-600">Please don&apos;t send a W-9 by email or text. Uploading it here keeps it private.</p>
        </details>
      )}

      <div className="hth-fade-up hth-fade-up-delay-1">
        <DocumentUploadForm
          kinds={DOCUMENT_KINDS}
          businesses={businesses.filter((b) => !b.isArchived).map((b) => ({ id: b.id, businessName: b.businessName }))}
          defaultKind={w9Status === "missing" || w9Status === "rejected" ? "W-9" : ""}
        />
      </div>

      <section className="mt-8 hth-fade-up hth-fade-up-delay-2">
        <h2 className="mb-3 text-3xl text-gray-900">On file</h2>
        <DocumentList documents={docs} />
      </section>
    </div>
  );
}
