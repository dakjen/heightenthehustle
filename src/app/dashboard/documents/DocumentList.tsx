"use client";

import { useState, useTransition } from "react";
import { deleteDocument, getDocumentActivity, reviewDocument, type DocumentActivity, type DocumentWithMeta } from "./actions";
import { inputClass } from "@/app/components/form";

const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
function size(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const STATUS: Record<DocumentWithMeta["status"], { label: string; className: string }> = {
  received: { label: "Waiting for review", className: "bg-gray-100 text-gray-700" },
  verified: { label: "Verified", className: "bg-green-100 text-green-800" },
  rejected: { label: "Needs a new copy", className: "bg-red-100 text-red-800" },
};

const ACTION_LABEL: Record<DocumentActivity["action"], string> = {
  upload: "Uploaded",
  view: "Viewed",
  download: "Downloaded",
  verify: "Verified",
  reject: "Rejected",
  delete: "Deleted",
  denied: "Refused access",
};

interface Props {
  documents: DocumentWithMeta[];
  /** Staff view: owner, reviewer, last opened, review buttons and the access log. */
  showOwner?: boolean;
}

export default function DocumentList({ documents, showOwner }: Props) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [activity, setActivity] = useState<{ id: number; rows: DocumentActivity[] | null; error?: string } | null>(null);

  if (documents.length === 0) {
    return <p className="text-gray-600">No documents yet.</p>;
  }

  function review(id: number, decision: "verified" | "rejected", note = "") {
    start(async () => {
      const r = await reviewDocument(id, decision, note);
      setMsg(r.error || r.message);
      if (!r.error) {
        setRejecting(null);
        setReason("");
      }
    });
  }

  function toggleActivity(id: number) {
    if (activity?.id === id) return setActivity(null);
    setActivity({ id, rows: null });
    start(async () => {
      try {
        const rows = await getDocumentActivity(id);
        setActivity((current) => (current?.id === id ? { id, rows } : current));
      } catch {
        setActivity((current) => (current?.id === id ? { id, rows: [], error: "Couldn't load activity. Please try again." } : current));
      }
    });
  }

  return (
    <div className="hth-card overflow-hidden">
      {msg && <p className="border-b border-gray-100 px-5 py-2 text-sm text-gray-600" role="status">{msg}</p>}
      <ul className="divide-y divide-gray-100">
        {documents.map((d) => {
          const status = STATUS[d.status];
          return (
            <li key={d.id} className="px-5 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#2b2b2b] text-xs font-bold uppercase text-white">
                  {d.fileName.split(".").pop()?.slice(0, 4) ?? "file"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
                    <span className="truncate">{d.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
                  </p>
                  <p className="truncate text-sm text-gray-600">
                    {d.kind} · {size(d.sizeBytes)} · <time suppressHydrationWarning dateTime={new Date(d.createdAt).toISOString()}>{date.format(new Date(d.createdAt))}</time>
                    {d.business ? ` · ${d.business.businessName}` : ""}
                    {showOwner ? ` · ${d.owner.name}` : ""}
                  </p>
                  {d.notes && <p className="mt-0.5 text-sm text-gray-500">{d.notes}</p>}
                  {d.status !== "received" && d.reviewedAt && (
                    <p className={`mt-0.5 text-sm ${d.status === "rejected" ? "text-red-700" : "text-gray-500"}`}>
                      {d.status === "verified" ? "Verified" : "Rejected"} by {showOwner ? d.reviewedBy?.name ?? "a former team member" : "the HTH team"} on{" "}
                      <time suppressHydrationWarning dateTime={new Date(d.reviewedAt).toISOString()}>{date.format(new Date(d.reviewedAt))}</time>
                      {d.reviewNote ? `: ${d.reviewNote}` : ""}
                    </p>
                  )}
                  {showOwner && (
                    <p className="mt-0.5 text-xs text-gray-500">
                      {d.lastOpened ? (
                        <>
                          Last opened by {d.lastOpened.actorName} ·{" "}
                          <time suppressHydrationWarning dateTime={new Date(d.lastOpened.at).toISOString()}>{dateTime.format(new Date(d.lastOpened.at))}</time>
                        </>
                      ) : "Not opened yet"}
                      {" · "}
                      <button type="button" onClick={() => toggleActivity(d.id)} className="font-semibold text-[#910000] hover:underline">
                        {activity?.id === d.id ? "Hide activity" : "Activity"}
                      </button>
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <a href={`/api/documents/${d.id}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border-2 border-[#910000] px-3 py-1.5 text-sm font-semibold text-[#910000] hover:bg-[#910000] hover:text-white">
                    View
                  </a>
                  <a href={`/api/documents/${d.id}?download=1`} className="rounded-lg border-2 border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:border-gray-400">
                    Download
                  </a>
                  {d.can.review && d.status !== "verified" && (
                    <button type="button" disabled={pending} onClick={() => review(d.id, "verified")} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-green-800 hover:bg-green-50">
                      Verify
                    </button>
                  )}
                  {d.can.review && d.status !== "rejected" && (
                    <button type="button" disabled={pending} onClick={() => { setRejecting(rejecting === d.id ? null : d.id); setReason(""); }} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-amber-800 hover:bg-amber-50">
                      Reject
                    </button>
                  )}
                  {d.can.delete && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        if (!confirm(`Delete "${d.title}"? This can't be undone.`)) return;
                        start(async () => {
                          const r = await deleteDocument(d.id);
                          setMsg(r.error || r.message);
                        });
                      }}
                      className="rounded-lg px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {rejecting === d.id && (
                <form
                  className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                  onSubmit={(e) => { e.preventDefault(); review(d.id, "rejected", reason); }}
                >
                  <label htmlFor={`reason-${d.id}`} className="sr-only">What should the member fix?</label>
                  <input
                    id={`reason-${d.id}`}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={500}
                    required
                    autoFocus
                    placeholder="What should they fix? e.g. The form isn't signed."
                    className={`${inputClass} py-2 text-sm`}
                  />
                  <button type="submit" disabled={pending || !reason.trim()} className="shrink-0 rounded-lg bg-[#910000] px-3 py-2 text-sm font-semibold text-white hover:bg-[#7a0000] disabled:opacity-50">
                    Send to member
                  </button>
                  <button type="button" onClick={() => setRejecting(null)} className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
                    Cancel
                  </button>
                </form>
              )}

              {activity?.id === d.id && (
                <div className="mt-3 rounded-lg bg-gray-50 px-4 py-3 text-sm">
                  {activity.rows === null ? (
                    <p className="text-gray-500">Loading…</p>
                  ) : activity.error ? (
                    <p className="text-red-700">{activity.error}</p>
                  ) : activity.rows.length === 0 ? (
                    <p className="text-gray-500">No activity recorded.</p>
                  ) : (
                    <ul className="space-y-1">
                      {activity.rows.map((a, i) => (
                        <li key={i} className="flex justify-between gap-4">
                          <span><span className={a.action === "denied" ? "font-semibold text-red-700" : "font-semibold text-gray-800"}>{ACTION_LABEL[a.action]}</span> by {a.actorName}</span>
                          <time suppressHydrationWarning dateTime={new Date(a.at).toISOString()} className="shrink-0 text-gray-500">{dateTime.format(new Date(a.at))}</time>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
