import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { getSession } from "@/lib/session";
import { privateBlobToken } from "@/lib/blob-tokens";
import { hit } from "@/lib/rate-limit";
import { canOpenDocument, checkSensitiveOpenRateLimit, logDocumentEvent, logDocumentEventQuietly } from "@/lib/documents";
import { INLINE_TYPES, isSensitiveKind } from "@/lib/document-rules";

/** Opening other members' W-9s, IDs and financials, per staff member. Enough for a review session, not for a bulk export. */
const SENSITIVE_OPENS_PER_WINDOW = 60;
const SENSITIVE_WINDOW_MS = 15 * 60 * 1000;
const PG_INT4_MAX = 2_147_483_647;

/** `attachment; filename="…"; filename*=UTF-8''…`, safe for any name a member gave the file. */
function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "document";
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/**
 * Authenticated download for a private document.
 *
 * Who may open what is decided in src/lib/documents.ts. Every open is logged;
 * for a sensitive kind the file is not sent unless that record was written. The
 * blob URL is never exposed, and only PDFs and plain images are ever shown
 * inline: anything else downloads, so an uploaded file can't run as a page here.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = session.user;

  const { id } = await params;
  const docId = Number(id);
  if (!Number.isInteger(docId) || docId < 1 || docId > PG_INT4_MAX) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const doc = await db.query.documents.findFirst({ where: eq(documents.id, docId) });
  // Not allowed looks the same as not found, so ids can't be probed for what exists.
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canOpenDocument(me, doc)) {
    await logDocumentEventQuietly(doc, "denied", me);
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const sensitive = isSensitiveKind(doc.kind);
  if (sensitive && doc.ownerId !== me.id) {
    let limit: { limited: boolean; retryAfterSeconds: number };
    try {
      limit = await checkSensitiveOpenRateLimit(me.id, SENSITIVE_OPENS_PER_WINDOW, SENSITIVE_WINDOW_MS);
    } catch (error) {
      console.error("document download: could not check global rate limit, falling back to in-memory:", error);
      limit = hit(`sensitive-doc:${me.id}`, SENSITIVE_OPENS_PER_WINDOW, SENSITIVE_WINDOW_MS);
    }
    if (limit.limited) {
      await logDocumentEventQuietly(doc, "denied", me);
      return NextResponse.json(
        { error: "Too many sensitive documents opened in a short time. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
  }

  const inline = new URL(request.url).searchParams.get("download") !== "1" && INLINE_TYPES.has(doc.contentType);
  try {
    await logDocumentEvent(doc, inline ? "view" : "download", me);
  } catch (error) {
    console.error(`document ${doc.id}: could not record access:`, error);
    if (sensitive) return NextResponse.json({ error: "We couldn't record this access, so the file wasn't opened. Please try again." }, { status: 503 });
  }

  const result = await get(doc.blobPathname, { access: "private", token: privateBlobToken() });
  if (!result || result.statusCode !== 200) return NextResponse.json({ error: "File missing from storage" }, { status: 404 });

  const contentLength = result.blob.size || doc.sizeBytes;
  const headers: Record<string, string> = {
    "Content-Type": inline ? doc.contentType : "application/octet-stream",
    ...(contentLength > 0 ? { "Content-Length": String(contentLength) } : {}),
    "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", doc.fileName),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
  };
  // Images open in a sandbox with nothing else allowed. PDFs can't take one (browser PDF viewers refuse to
  // render sandboxed), but those viewers keep a PDF's own scripts away from our pages anyway.
  if (inline && doc.contentType.startsWith("image/")) {
    headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox";
  }
  return new Response(result.stream, { headers });
}
