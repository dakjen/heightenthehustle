"use client";

import { useMemo, useState } from "react";
import type { DocumentWithMeta } from "@/app/dashboard/documents/actions";
import DocumentList from "@/app/dashboard/documents/DocumentList";
import DocumentUploadForm from "@/app/dashboard/documents/DocumentUploadForm";
import { inputClass, secondaryButtonClass, ghostButtonClass } from "@/app/components/form";
import { W9_STATUS_LABEL, type W9Status } from "@/lib/document-rules";

interface Member { id: number; name: string; email: string }

interface Props {
  documents: DocumentWithMeta[];
  members: Member[];
  /** Every member's W-9 standing, even when the viewer can't open W-9s. */
  w9: Record<number, W9Status>;
  /** Kinds this viewer may see and upload for a member. */
  kinds: readonly string[];
  canSeeSensitive: boolean;
  initialQuery?: string;
  initialStatus?: string;
}

export default function DocumentsAdminClient({ documents, members, w9, kinds, canSeeSensitive, initialQuery = "", initialStatus = "" }: Props) {
  const [q, setQ] = useState(initialQuery);
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [uploadFor, setUploadFor] = useState<{ member: Member; kind: string } | null>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return documents.filter((d) => {
      if (kind && d.kind !== kind) return false;
      if (status && d.status !== status) return false;
      if (!needle) return true;
      return [d.title, d.fileName, d.owner.name, d.owner.email, d.business?.businessName ?? "", d.notes ?? ""].some((v) => v.toLowerCase().includes(needle));
    });
  }, [documents, q, kind, status]);

  // Members whose W-9 is missing or was rejected.
  const needW9 = members.filter((m) => {
    const s = w9[m.id] ?? "missing";
    return s === "missing" || s === "rejected";
  });
  const waiting = documents.filter((d) => d.status === "received").length;

  return (
    <div className="w-full">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[#910000] uppercase tracking-[0.3em] text-xs font-semibold mb-2">Admin</p>
          <h1 className="text-5xl text-gray-900 leading-none">Member documents</h1>
          <p className="mt-2 text-gray-600">
            {documents.length} files you can open · {waiting} waiting for review · {needW9.length} member{needW9.length === 1 ? "" : "s"} without a usable W-9
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={`${inputClass} w-auto py-2 text-sm`} aria-label="Filter by type">
            <option value="">All types</option>
            {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} w-auto py-2 text-sm`} aria-label="Filter by status">
            <option value="">Any status</option>
            <option value="received">Waiting for review</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, member, business…" className={`${inputClass} w-64 py-2 text-sm`} />
        </div>
      </header>

      {!canSeeSensitive && (
        <p className="mb-6 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
          W-9s, IDs and financials are hidden from this list. You can still see who has a W-9 on file. To open them, ask an admin for sensitive-document access.
        </p>
      )}

      {needW9.length > 0 && (
        <details className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <summary className="cursor-pointer font-semibold">Members without a usable W-9 ({needW9.length})</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {needW9.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span>{m.name} <span className="text-amber-700">· {m.email} · {W9_STATUS_LABEL[w9[m.id] ?? "missing"]}</span></span>
                {canSeeSensitive && (
                  <button type="button" onClick={() => setUploadFor({ member: m, kind: "W-9" })} className="text-xs font-semibold text-[#910000] hover:underline">Upload for them</button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mb-6">
        {uploadFor ? (
          <div className="space-y-3">
            <DocumentUploadForm
              key={`${uploadFor.member.id}-${uploadFor.kind}`}
              kinds={kinds}
              businesses={[]}
              ownerId={uploadFor.member.id}
              ownerName={uploadFor.member.name}
              defaultKind={uploadFor.kind}
            />
            <button type="button" onClick={() => setUploadFor(null)} className={ghostButtonClass}>Done</button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <select
              defaultValue=""
              onChange={(e) => { const m = members.find((x) => x.id === Number(e.target.value)); if (m) setUploadFor({ member: m, kind: "" }); }}
              className={`${inputClass} w-auto py-2 text-sm`}
              aria-label="Upload on behalf of a member"
            >
              <option value="" disabled>Upload on behalf of…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.email}</option>)}
            </select>
            <span className={`${secondaryButtonClass} pointer-events-none py-2 text-sm opacity-0`} aria-hidden>spacer</span>
          </div>
        )}
      </div>

      <DocumentList documents={shown} showOwner />
    </div>
  );
}
