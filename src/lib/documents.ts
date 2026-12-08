/**
 * Server-side rules for member documents (W-9s, IDs, decks, financials).
 *
 * The download route, the document actions and the admin pages all ask this
 * module, so the rules can't drift between them:
 *  - an owner can always open their own documents;
 *  - staff can open members' documents, except W-9s, IDs and financials, which need an
 *    admin or a team member holding `canViewSensitiveDocuments`. That
 *    permission is an add-on: on its own it grants no admin area;
 *  - every upload, open, review and delete is written to `document_access_log`,
 *    and a sensitive document is not handed over when that record can't be written;
 *  - once verified, a document stays on record: only an admin can delete it.
 *
 * A plain module, not `"use server"`: these helpers take ids from the caller
 * and must never be reachable as server actions.
 */
import { and, count, desc, eq, gte, inArray, min, ne, or } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { del, get } from "@vercel/blob";
import { db } from "@/db";
import { documentAccessLog, documentActionEnum, documents, users, type SecureDocument } from "@/db/schema";
import type { UserSession } from "@/lib/session";
import { canAccessAdminArea } from "@/lib/auth";
import { privateBlobToken } from "@/lib/blob-tokens";
import { clientIp } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import { SENSITIVE_DOCUMENT_KINDS, bestW9Status, isSensitiveKind, type DocumentStatus, type W9Status } from "@/lib/document-rules";

type DocRef = Pick<SecureDocument, "id" | "ownerId" | "kind">;
type Actor = Pick<UserSession, "id" | "name">;
export type DocumentAction = (typeof documentActionEnum.enumValues)[number];

// ---------- Who may do what ----------

/** Admins, and staff granted the add-on permission. */
export function canViewSensitiveDocuments(user: UserSession): boolean {
  if (user.role === "admin") return true;
  return user.role === "internal" && canAccessAdminArea(user) && user.canViewSensitiveDocuments;
}

export function canOpenDocument(user: UserSession, doc: Pick<SecureDocument, "ownerId" | "kind">): boolean {
  if (doc.ownerId === user.id) return true;
  if (!canAccessAdminArea(user)) return false;
  return !isSensitiveKind(doc.kind) || canViewSensitiveDocuments(user);
}

/** Staff may verify or reject documents they can open, but never their own. */
export function canReviewDocument(user: UserSession, doc: Pick<SecureDocument, "ownerId" | "kind">): boolean {
  return doc.ownerId !== user.id && canAccessAdminArea(user) && canOpenDocument(user, doc);
}

/** Anyone who can open a document may delete it until it is verified; after that, admins only. */
export function canDeleteDocument(user: UserSession, doc: Pick<SecureDocument, "ownerId" | "kind" | "status">): boolean {
  if (!canOpenDocument(user, doc)) return false;
  return doc.status !== "verified" || user.role === "admin";
}

/** Staff uploading on a member's behalf. Sensitive kinds need the sensitive-documents permission. */
export function canUploadFor(user: UserSession, kind: string): boolean {
  return canAccessAdminArea(user) && (!isSensitiveKind(kind) || canViewSensitiveDocuments(user));
}

/** Kinds to leave out of lists shown to this user. */
export function hiddenKindsFor(user: UserSession): string[] {
  return canViewSensitiveDocuments(user) ? [] : [...SENSITIVE_DOCUMENT_KINDS];
}

// ---------- Access log ----------

async function requestIp(): Promise<string | null> {
  try {
    return await clientIp();
  } catch {
    return null; // not inside a request (e.g. a script)
  }
}

function logRow(doc: DocRef, action: DocumentAction, actor: Actor, ip: string | null) {
  return { documentId: doc.id, ownerId: doc.ownerId, kind: doc.kind, action, actorId: actor.id, actorName: actor.name, ip };
}

/** Record one event. Throws if the row can't be written; callers decide whether that blocks the action. */
export async function logDocumentEvent(doc: DocRef, action: DocumentAction, actor: Actor): Promise<void> {
  await db.insert(documentAccessLog).values(logRow(doc, action, actor, await requestIp()));
}

/** Record one event without letting a logging failure break the caller. */
export async function logDocumentEventQuietly(doc: DocRef, action: DocumentAction, actor: Actor): Promise<void> {
  try {
    await logDocumentEvent(doc, action, actor);
  } catch (error) {
    console.error(`document access log: could not record ${action} of document ${doc.id}:`, error);
  }
}

/** The most recent view or download of each document, for the admin list. */
export async function lastOpened(documentIds: number[]): Promise<Map<number, { actorName: string; at: Date }>> {
  const map = new Map<number, { actorName: string; at: Date }>();
  if (documentIds.length === 0) return map;
  const rows = await db
    .selectDistinctOn([documentAccessLog.documentId], {
      documentId: documentAccessLog.documentId,
      actorName: documentAccessLog.actorName,
      at: documentAccessLog.createdAt,
    })
    .from(documentAccessLog)
    .where(and(inArray(documentAccessLog.documentId, documentIds), inArray(documentAccessLog.action, ["view", "download"])))
    .orderBy(documentAccessLog.documentId, desc(documentAccessLog.createdAt));
  for (const r of rows) map.set(r.documentId, { actorName: r.actorName, at: r.at });
  return map;
}

/**
 * Global rate limit for opening other members' sensitive documents, backed by
 * `document_access_log` so the cap holds across all serverless instances.
 */
export async function checkSensitiveOpenRateLimit(
  actorId: number,
  limit: number,
  windowMs: number,
): Promise<{ limited: boolean; retryAfterSeconds: number }> {
  const now = Date.now();
  const since = new Date(now - windowMs);
  const [row] = await db
    .select({ n: count(), oldest: min(documentAccessLog.createdAt) })
    .from(documentAccessLog)
    .where(
      and(
        eq(documentAccessLog.actorId, actorId),
        ne(documentAccessLog.ownerId, actorId),
        inArray(documentAccessLog.kind, SENSITIVE_DOCUMENT_KINDS as SecureDocument["kind"][]),
        inArray(documentAccessLog.action, ["view", "download"]),
        gte(documentAccessLog.createdAt, since),
      ),
    );
  const n = row?.n ?? 0;
  if (n < limit) return { limited: false, retryAfterSeconds: 0 };
  const oldestMs = row?.oldest ? new Date(row.oldest).getTime() : now;
  const retryAfterSeconds = Math.max(1, Math.ceil((oldestMs + windowMs - now) / 1000));
  return { limited: true, retryAfterSeconds };
}

// ---------- File checks ----------

const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"]);

/**
 * What the file's first bytes say it is, for the types a W-9 or ID may be:
 * PDF, PNG, JPEG, WebP or HEIC. Null for anything else. The browser's claimed
 * type is never trusted for these files.
 */
export function sniffFileType(bytes: Uint8Array): string | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (from: number, to: number) => b.subarray(from, to).toString("latin1");
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 8) === "PNG\r\n\x1a\n") return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 12 && ascii(4, 8) === "ftyp" && HEIF_BRANDS.has(ascii(8, 12))) return "image/heic";
  // PDF readers accept the header anywhere in the first kilobyte.
  if (ascii(0, 1024).includes("%PDF-")) return "application/pdf";
  return null;
}

/** The first `length` bytes of a private blob, without downloading the rest. */
export async function readBlobStart(pathname: string, length = 1024): Promise<Uint8Array> {
  const result = await get(pathname, {
    access: "private",
    useCache: false,
    token: privateBlobToken(),
    headers: { Range: `bytes=0-${length - 1}` },
  });
  if (!result || result.statusCode !== 200) throw new Error(`readBlobStart: ${pathname} not found`);
  const reader = result.stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < length) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks).subarray(0, length);
}

// ---------- W-9 standing ----------

/**
 * Each member's W-9 standing (see bestW9Status). Reads only kind and status,
 * never the file, so any staff member may see it.
 */
export async function w9StatusFor(ownerIds: number[]): Promise<Record<number, W9Status>> {
  const statuses = new Map<number, DocumentStatus[]>(ownerIds.map((id) => [id, []]));
  if (ownerIds.length > 0) {
    const rows = await db
      .select({ ownerId: documents.ownerId, status: documents.status })
      .from(documents)
      .where(and(eq(documents.kind, "W-9"), inArray(documents.ownerId, ownerIds)));
    for (const r of rows) statuses.get(r.ownerId)?.push(r.status);
  }
  return Object.fromEntries([...statuses].map(([id, s]) => [id, bestW9Status(s)]));
}

// ---------- Deleting a member ----------

/**
 * Delete a user together with every document they own.
 *
 * The rows go in one transaction with the user, so if anything else still
 * points at the user (businesses, messages…) nothing is deleted at all. The
 * files are removed only after that succeeds; if storage fails then, the
 * nightly sweep (/api/cron/sweep-uploads) removes the leftovers.
 */
export async function deleteUserAndDocuments(userId: number, actor: Actor): Promise<void> {
  const owned = await db.query.documents.findMany({
    where: eq(documents.ownerId, userId),
    columns: { id: true, ownerId: true, kind: true, blobPathname: true },
  });
  const removeUser = db.delete(users).where(eq(users.id, userId));
  if (owned.length === 0) {
    await removeUser;
    return;
  }

  const ip = await requestIp();
  const ops: [BatchItem<"pg">, ...BatchItem<"pg">[]] = [
    db.insert(documentAccessLog).values(owned.map((d) => logRow(d, "delete", actor, ip))),
    db.delete(documents).where(inArray(documents.id, owned.map((d) => d.id))),
    removeUser,
  ];
  await db.batch(ops);

  try {
    await del(owned.map((d) => d.blobPathname), { token: privateBlobToken() });
  } catch (error) {
    console.error(`deleteUserAndDocuments: user ${userId} deleted but ${owned.length} file(s) are still in storage; the sweep will remove them:`, error);
  }
}

// ---------- Notifications ----------

/** Admins and team members who can open sensitive documents. Never throws. */
export async function notifyDocumentReviewers(subject: string, text: string, html: string): Promise<void> {
  try {
    const reviewers = await db.query.users.findMany({
      where: and(
        eq(users.status, "approved"),
        or(
          eq(users.role, "admin"),
          and(
            eq(users.role, "internal"),
            eq(users.canViewSensitiveDocuments, true),
            or(eq(users.canApproveRequests, true), eq(users.canManageClasses, true), eq(users.canManageBusinesses, true)),
          ),
        ),
      ),
      columns: { email: true, name: true },
    });
    await Promise.all(reviewers.map((r) => sendEmail({ to: { email: r.email, name: r.name }, subject, text, html })));
  } catch (error) {
    console.warn("notifyDocumentReviewers failed:", error);
  }
}
