import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pitchApplicationFiles, pitchApplications } from "@/db/schema";
import { getSession } from "@/lib/session";
import { isStaff } from "@/lib/auth";
import { privateBlobToken } from "@/lib/blob-tokens";

/**
 * Authenticated download for a private pitch file.
 *   /api/pitch/files/<fileId>            an application attachment
 *   /api/pitch/files/<applicationId>?deck=1   the final pitch deck
 * Only the applicant or staff may fetch it; the blob URL is never exposed.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const url = new URL(request.url);

  let file: { ownerId: number; pathname: string; fileName: string; contentType: string; size: number } | null = null;
  if (url.searchParams.get("deck") === "1") {
    const app = await db.query.pitchApplications.findFirst({ where: eq(pitchApplications.id, id) });
    if (app?.deckBlobPathname) file = { ownerId: app.userId, pathname: app.deckBlobPathname, fileName: app.deckFileName ?? "pitch-deck", contentType: app.deckContentType ?? "application/octet-stream", size: app.deckSizeBytes ?? 0 };
  } else {
    const row = await db.query.pitchApplicationFiles.findFirst({ where: eq(pitchApplicationFiles.id, id), with: { application: { columns: { userId: true } } } });
    if (row) file = { ownerId: row.application.userId, pathname: row.blobPathname, fileName: row.fileName, contentType: row.contentType, size: row.sizeBytes };
  }
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (file.ownerId !== session.user.id && !isStaff(session.user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const result = await get(file.pathname, { access: "private", token: privateBlobToken() });
  if (!result) return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  const safeName = file.fileName.replace(/["\r\n]/g, "_");
  return new Response(result.stream, {
    headers: {
      "Content-Type": file.contentType,
      ...(file.size ? { "Content-Length": String(file.size) } : {}),
      // Always a download: these are files from members, never rendered on our domain.
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
