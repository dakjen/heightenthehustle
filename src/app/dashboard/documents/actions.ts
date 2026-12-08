"use server";

import { db } from "@/db";
import { documents, documentAccessLog, documentKindEnum, businesses, users, type SecureDocument } from "@/db/schema";
import { and, desc, eq, getTableColumns, ne, notInArray } from "drizzle-orm";
import { put, del } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { privateBlobToken } from "@/lib/blob-tokens";
import { claimUpload, directPrefix, isClaimError } from "@/lib/direct-uploads";
import { getSession } from "@/lib/session";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { notifyHtml, esc, appUrl } from "@/lib/notify";
import {
  canDeleteDocument, canOpenDocument, canReviewDocument, canUploadFor, hiddenKindsFor, lastOpened,
  logDocumentEventQuietly, notifyDocumentReviewers, readBlobStart, sniffFileType, type DocumentAction,
} from "@/lib/documents";
import { isSensitiveKind, needsPdfOrPhoto, SENSITIVE_MAX_BYTES } from "@/lib/document-rules";
import { FormState } from "@/types/form-state";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TYPES } from "./constants";

const TITLE_MAX = 200;
const NOTES_MAX = 1000;
const REVIEW_NOTE_MAX = 500;

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

type Kind = SecureDocument["kind"];

// Every column except the private blob key, which never leaves the server.
const { blobPathname: _blobPathname, ...listColumns } = getTableColumns(documents);
const documentColumns = Object.fromEntries(Object.keys(listColumns).map((name) => [name, true])) as {
  [K in keyof Omit<SecureDocument, "blobPathname">]: true;
};

export type DocumentWithMeta = Omit<SecureDocument, "blobPathname"> & {
  owner: { id: number; name: string; email: string };
  business: { id: number; businessName: string } | null;
  /** Staff view only; members see "the HTH team". */
  reviewedBy: { id: number; name: string } | null;
  /** Staff view only: the latest view or download. */
  lastOpened: { actorName: string; at: Date } | null;
  /** What the viewer may do with this row, decided on the server. */
  can: { review: boolean; delete: boolean };
};

export interface DocumentActivity {
  action: DocumentAction;
  actorName: string;
  at: Date;
}

function revalidateDocuments() {
  revalidatePath("/dashboard/documents");
  revalidatePath("/dashboard/admin/documents");
  revalidatePath("/dashboard");
}

/** True when a document row already points at this stored file. */
async function isTaken(pathname: string): Promise<boolean> {
  const row = await db.query.documents.findFirst({ where: eq(documents.blobPathname, pathname), columns: { id: true } });
  return Boolean(row);
}

/** Remove a file this request stored or claimed but didn't keep. Never removes a file a row points at. */
async function discard(stored: { pathname: string } | null): Promise<void> {
  if (!stored) return;
  try {
    if (!(await isTaken(stored.pathname))) await del(stored.pathname, { token: privateBlobToken() });
  } catch (error) {
    console.warn("uploadDocument: could not remove an unused upload (the sweep will):", error);
  }
}

/** Discard an unclaimed `file__blob` uploaded by `userId` when validation fails before `claimUpload`. */
async function discardPendingBlob(formData: FormData, userId: number): Promise<void> {
  const raw = formData.get("file__blob");
  if (typeof raw !== "string" || !raw) return;
  try {
    const ref = JSON.parse(raw) as { pathname?: unknown };
    const pathname = typeof ref.pathname === "string" ? ref.pathname : "";
    const allowed = [directPrefix("document", userId), directPrefix("sensitive-document", userId)];
    if (!pathname || pathname.includes("..") || !allowed.some((p) => pathname.startsWith(p))) return;
    await discard({ pathname });
  } catch {
    // malformed JSON; nothing to discard
  }
}

/** "a W-9", "an ID document", "a Pitch Deck". */
function kindPhrase(kind: Kind): string {
  if (kind === "ID / Verification") return "an ID document";
  if (kind === "Financials") return "financial documents";
  return `a ${kind}`;
}

/** Documents the signed-in member owns. */
export async function getMyDocuments(): Promise<DocumentWithMeta[]> {
  const session = await getSession();
  if (!session?.user) return [];
  const me = session.user;
  try {
    const rows = await db.query.documents.findMany({
      where: eq(documents.ownerId, me.id),
      columns: documentColumns,
      orderBy: [desc(documents.createdAt)],
      with: {
        owner: { columns: { id: true, name: true, email: true } },
        business: { columns: { id: true, businessName: true } },
      },
    });
    return rows.map((d) => ({ ...d, reviewedBy: null, lastOpened: null, can: { review: false, delete: canDeleteDocument(me, d) } }));
  } catch (error) {
    console.error("getMyDocuments failed (run `npm run db:apply`?):", error);
    return [];
  }
}

/** Member documents for the admin view. W-9s, IDs and financials are left out unless the viewer may open them. */
export async function getAllDocuments(): Promise<DocumentWithMeta[]> {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) return [];
  const hidden = hiddenKindsFor(user) as Kind[];
  try {
    const rows = await db.query.documents.findMany({
      where: hidden.length ? notInArray(documents.kind, hidden) : undefined,
      columns: documentColumns,
      orderBy: [desc(documents.createdAt)],
      with: {
        owner: { columns: { id: true, name: true, email: true } },
        business: { columns: { id: true, businessName: true } },
        reviewedBy: { columns: { id: true, name: true } },
      },
    });
    const opened = await lastOpened(rows.map((r) => r.id)).catch((error) => {
      console.error("getAllDocuments: could not read the access log:", error);
      return new Map<number, { actorName: string; at: Date }>();
    });
    return rows.map((d) => ({
      ...d,
      lastOpened: opened.get(d.id) ?? null,
      can: { review: canReviewDocument(user, d), delete: canDeleteDocument(user, d) },
    }));
  } catch (error) {
    console.error("getAllDocuments failed (run `npm run db:apply`?):", error);
    return [];
  }
}

/** The access log for one document, newest first. Staff who can open the document only. */
export async function getDocumentActivity(id: number): Promise<DocumentActivity[]> {
  const session = await getSession();
  if (!session?.user || !canAccessAdminArea(session.user) || !Number.isInteger(id)) return [];
  const doc = await db.query.documents.findFirst({ where: eq(documents.id, id), columns: { ownerId: true, kind: true } });
  if (!doc || !canOpenDocument(session.user, doc)) return [];
  return db
    .select({ action: documentAccessLog.action, actorName: documentAccessLog.actorName, at: documentAccessLog.createdAt })
    .from(documentAccessLog)
    .where(eq(documentAccessLog.documentId, id))
    .orderBy(desc(documentAccessLog.createdAt))
    .limit(50);
}

/**
 * Upload a document to PRIVATE blob storage. The blob pathname is stored server-side only;
 * downloads go through /api/documents/[id], which applies the rules in src/lib/documents.ts.
 * Staff may upload on a member's behalf by passing ownerId.
 *
 * W-9s and IDs are held to a stricter rule: a PDF or a photo up to 15 MB, checked
 * from the file's own bytes, uploaded through the "sensitive-document" kind.
 * Financials share their access rules but accept the usual file types.
 */
export async function uploadDocument(prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;

  const kindRaw = text(formData, "kind");
  const kind = (documentKindEnum.enumValues as readonly string[]).includes(kindRaw) ? (kindRaw as Kind) : null;
  const title = text(formData, "title");
  const notes = text(formData, "notes");
  const businessIdRaw = text(formData, "businessId");
  const ownerIdRaw = text(formData, "ownerId");
  const file = formData.get("file");

  // Who will own this document? Staff may upload for a member; everyone else only for themselves.
  let owner = { id: me.id, name: me.name };
  if (ownerIdRaw && Number(ownerIdRaw) !== me.id) {
    if (!canAccessAdminArea(me)) {
      await discardPendingBlob(formData, me.id);
      return { message: "", error: "You can only upload your own documents." };
    }
    const target = Number.isInteger(Number(ownerIdRaw))
      ? await db.query.users.findFirst({ where: and(eq(users.id, Number(ownerIdRaw)), eq(users.role, "external"), eq(users.status, "approved")), columns: { id: true, name: true } })
      : undefined;
    if (!target) {
      await discardPendingBlob(formData, me.id);
      return { message: "", error: "That member wasn't found." };
    }
    owner = target;
  }
  const onBehalf = owner.id !== me.id;
  if (kind && onBehalf && !canUploadFor(me, kind)) {
    await discardPendingBlob(formData, me.id);
    return { message: "", error: "Only admins and team members with sensitive-document access can upload a W-9, ID or financials for a member." };
  }

  // Large files arrive as a reference to a direct-to-storage upload; small ones as the file itself.
  const sensitive = kind !== null && isSensitiveKind(kind);
  const strict = kind !== null && needsPdfOrPhoto(kind);
  const claimed = kind ? await claimUpload(formData, "file", strict ? "sensitive-document" : "document", me.id, { isTaken }) : null;
  const upload = claimed && !isClaimError(claimed) ? claimed : null;

  const fieldErrors: Record<string, string> = {};
  if (!kind) fieldErrors.kind = "Choose a document type.";
  if (!title) fieldErrors.title = "Give the document a name.";
  else if (title.length > TITLE_MAX) fieldErrors.title = `Keep the name under ${TITLE_MAX} characters.`;
  if (notes.length > NOTES_MAX) fieldErrors.notes = `Keep notes under ${NOTES_MAX} characters.`;

  let small: File | null = null;
  if (isClaimError(claimed)) {
    fieldErrors.file = claimed.error;
  } else if (!upload) {
    const hasPendingBlob = typeof formData.get("file__blob") === "string" && Boolean(formData.get("file__blob"));
    if (!kind && hasPendingBlob) {
      // A direct upload arrived without a document type; don't report a false missing-file error.
    } else if (!(file instanceof File) || file.size === 0) fieldErrors.file = "Choose a file to upload.";
    else if (file.size > (strict ? SENSITIVE_MAX_BYTES : DOCUMENT_MAX_BYTES)) fieldErrors.file = "File must be 15 MB or smaller.";
    else if (!strict && file.type && !DOCUMENT_TYPES.has(file.type)) fieldErrors.file = "Upload a PDF, Word, Excel, PowerPoint, PNG or JPG file.";
    else small = file; // a W-9 or ID is checked from its bytes below
  }

  // A W-9 or ID must really be a PDF or a photo, whatever its name or the browser says.
  let sniffed: string | null = null;
  let readFailed = false;
  if (strict && !fieldErrors.file && (upload || small)) {
    try {
      const start = upload ? await readBlobStart(upload.pathname) : new Uint8Array(await (small as File).slice(0, 1024).arrayBuffer());
      sniffed = sniffFileType(start);
    } catch (error) {
      readFailed = true;
      console.error("uploadDocument: could not read the start of the file:", error);
    }
    if (readFailed) fieldErrors.file = "We couldn't verify the uploaded file right now. Please try again.";
    else if (!sniffed) fieldErrors.file = "Upload your W-9 or ID as a PDF or a photo (PNG, JPG, WebP or HEIC).";
  }

  if (!kind || Object.keys(fieldErrors).length) {
    if (upload) await discard(upload);
    else await discardPendingBlob(formData, me.id);
    return { message: "", error: "Please fix the highlighted fields.", fieldErrors };
  }

  let businessId: number | null = null;
  if (businessIdRaw) {
    const owned = Number.isInteger(Number(businessIdRaw))
      ? await db.query.businesses.findFirst({
          where: and(eq(businesses.id, Number(businessIdRaw)), eq(businesses.userId, owner.id)),
          columns: { id: true },
        })
      : undefined;
    if (!owned) {
      await discard(upload);
      return { message: "", error: "That business doesn't belong to this member." };
    }
    businessId = owned.id;
  }

  let stored: { pathname: string; fileName: string; contentType: string; size: number } | null = upload;
  try {
    if (!stored) {
      const f = small as File;
      const safeName = f.name.replace(/[^\w.-]+/g, "_").slice(-100);
      const contentType = sniffed ?? (f.type || "application/octet-stream");
      const blob = await put(`documents/${owner.id}/${Date.now()}-${safeName}`, f, {
        access: "private",
        addRandomSuffix: true,
        contentType,
        token: privateBlobToken(),
      });
      stored = { pathname: blob.pathname, fileName: f.name.slice(0, 200), contentType, size: f.size };
    }

    const [row] = await db
      .insert(documents)
      .values({
        ownerId: owner.id,
        businessId,
        kind,
        title,
        fileName: stored.fileName,
        contentType: sniffed ?? stored.contentType, // for a W-9 or ID, what the bytes say
        sizeBytes: stored.size,
        blobPathname: stored.pathname,
        notes: notes || null,
        uploadedById: me.id,
      })
      .returning({ id: documents.id, ownerId: documents.ownerId, kind: documents.kind });
    await logDocumentEventQuietly(row, "upload", me);
  } catch (error) {
    console.error("uploadDocument failed:", error);
    await discard(stored);
    return { message: "", error: "Upload failed. Please try again." };
  }

  // Tell the reviewers a W-9, ID or financials are waiting. Never the file, its name or notes: email isn't private.
  if (sensitive && !onBehalf) {
    const link = { href: `${appUrl()}/dashboard/admin/documents?status=received`, label: "Review in the portal" };
    await notifyDocumentReviewers(
      `${me.name} uploaded ${kindPhrase(kind)}`,
      `${me.name} uploaded ${kindPhrase(kind)} to the HTH portal. It's waiting for review: ${link.href}`,
      notifyHtml(`${esc(me.name)} uploaded ${esc(kindPhrase(kind))}`, "<p>It's waiting for review in Member Documents. The file is not attached to this email; open it in the portal.</p>", link),
    );
  }

  revalidateDocuments();
  return { message: `${title} uploaded securely.`, error: "" };
}

/** Verify or reject a member's document, and email them the outcome. */
export async function reviewDocument(id: number, decision: "verified" | "rejected", note: string): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;

  if (!Number.isInteger(id) || (decision !== "verified" && decision !== "rejected")) return { message: "", error: "Bad request." };
  const reason = typeof note === "string" ? note.trim() : "";
  if (decision === "rejected" && !reason) return { message: "", error: "Tell the member what to fix." };
  if (reason.length > REVIEW_NOTE_MAX) return { message: "", error: `Keep the note under ${REVIEW_NOTE_MAX} characters.` };

  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, id),
    columns: { id: true, ownerId: true, kind: true, title: true },
    with: { owner: { columns: { name: true, email: true } } },
  });
  if (!doc || !canOpenDocument(me, doc)) return { message: "", error: "Document not found." };
  if (!canReviewDocument(me, doc)) return { message: "", error: "You can't review your own documents." };

  try {
    const [updated] = await db
      .update(documents)
      .set({ status: decision, reviewedById: me.id, reviewedAt: new Date(), reviewNote: reason || null })
      .where(eq(documents.id, id))
      .returning({ id: documents.id });
    if (!updated) return { message: "", error: "Document not found." };
  } catch (error) {
    console.error("reviewDocument failed:", error);
    return { message: "", error: "Couldn't save the review. Please try again." };
  }
  await logDocumentEventQuietly(doc, decision === "verified" ? "verify" : "reject", me);

  // Sent even to members who opted out: this is about their own paperwork, not a mass message.
  const link = { href: `${appUrl()}/dashboard/documents`, label: "Open My Documents" };
  const verified = decision === "verified";
  await sendEmail({
    to: { email: doc.owner.email, name: doc.owner.name },
    subject: verified ? `Your ${doc.kind} is verified` : `Please upload a new ${doc.kind}`,
    text: `Hi ${doc.owner.name},\n\n${verified ? `The HTH team verified "${doc.title}". Nothing else is needed from you.` : `The HTH team couldn't accept "${doc.title}".\n\n${reason}\n\nPlease upload a corrected copy in the portal.`}\n\n${link.href}`,
    html: notifyHtml(
      verified ? `Your ${esc(doc.kind)} is verified` : `Please upload a new ${esc(doc.kind)}`,
      `<p>Hi ${esc(doc.owner.name)},</p>${verified
        ? `<p>The HTH team verified <strong>${esc(doc.title)}</strong>. Nothing else is needed from you.</p>`
        : `<p>The HTH team couldn't accept <strong>${esc(doc.title)}</strong>:</p><blockquote>${esc(reason).replace(/\n/g, "<br/>")}</blockquote><p>Please upload a corrected copy in the portal. Don't send it by email.</p>`}`,
      link,
    ),
  });

  revalidateDocuments();
  return { message: verified ? "Marked verified. The member has been told." : "Rejected. The member has been asked for a new copy.", error: "" };
}

/** Delete a document and its file. Verified documents stay on record unless an admin removes them. */
export async function deleteDocument(id: number): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  if (!Number.isInteger(id)) return { message: "", error: "Document not found." };

  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, id),
    columns: { id: true, ownerId: true, kind: true, status: true, blobPathname: true },
  });
  if (!doc || !canOpenDocument(me, doc)) return { message: "", error: "Document not found." };
  if (!canDeleteDocument(me, doc)) {
    return { message: "", error: "Verified documents stay on record. Ask an HTH admin if this one needs to be removed." };
  }

  // Remove the database row first with the verified-status guard in the same statement,
  // so a concurrent Verify can never have its file wiped by a non-admin, and double-clicks
  // can't log duplicate deletes. If storage fails afterward, the nightly sweep removes the file.
  const deleteWhere = me.role === "admin" ? eq(documents.id, id) : and(eq(documents.id, id), ne(documents.status, "verified"));
  const [removed] = await db
    .delete(documents)
    .where(deleteWhere)
    .returning({ id: documents.id, ownerId: documents.ownerId, kind: documents.kind, blobPathname: documents.blobPathname });
  if (!removed) {
    const current = await db.query.documents.findFirst({ where: eq(documents.id, id), columns: { status: true } });
    if (current?.status === "verified") {
      return { message: "", error: "Verified documents stay on record. Ask an HTH admin if this one needs to be removed." };
    }
    return { message: "", error: "Document not found." };
  }

  await logDocumentEventQuietly(removed, "delete", me);
  try {
    await del(removed.blobPathname, { token: privateBlobToken() });
  } catch (error) {
    console.error(`deleteDocument: record ${removed.id} deleted but file is still in storage; the sweep will remove it:`, error);
  }
  revalidateDocuments();
  return { message: "Document deleted.", error: "" };
}
