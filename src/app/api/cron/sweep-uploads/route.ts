import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { list, del } from "@vercel/blob";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { privateBlobToken } from "@/lib/blob-tokens";

export const dynamic = "force-dynamic";

/**
 * Nightly clean-up of private document files that no record points at:
 * direct uploads from forms that were never submitted, and files left behind
 * when a delete couldn't reach storage. Only the document folders are swept,
 * and anything younger than a day is left alone because its form may still be
 * on its way.
 *
 * Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET` (see vercel.json).
 */
// Small files posted with the form, then the two direct-upload kinds (see directPrefix in src/lib/direct-uploads.ts).
const PREFIXES = ["documents/", "uploads/document/", "uploads/sensitive-document/"];
const MIN_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Brake: when most old files look orphaned, something is wrong (say, this
 * deployment points at an empty database) rather than that many forms were
 * abandoned. Delete nothing and say so.
 */
const MAX_ORPHAN_SHARE = 0.5;
const BRAKE_MIN_FILES = 20;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const token = privateBlobToken();
  // Collect first, delete after, so the brake can look at the whole picture.
  const cutoff = Date.now() - MIN_AGE_MS;
  let old = 0;
  const orphans: string[] = [];
  for (const prefix of PREFIXES) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, cursor, limit: 1000, token });
      const aged = page.blobs.filter((b) => new Date(b.uploadedAt).getTime() < cutoff).map((b) => b.pathname);
      old += aged.length;
      if (aged.length) {
        const kept = await db.select({ pathname: documents.blobPathname }).from(documents).where(inArray(documents.blobPathname, aged));
        const keep = new Set(kept.map((r) => r.pathname));
        orphans.push(...aged.filter((p) => !keep.has(p)));
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }

  if (old >= BRAKE_MIN_FILES && orphans.length > old * MAX_ORPHAN_SHARE) {
    console.error(`sweep-uploads: ${orphans.length} of ${old} document files have no record. Not deleting anything; check DATABASE_URL and the blob store.`);
    return NextResponse.json({ checked: old, orphans: orphans.length, removed: 0, skipped: "too many orphans" }, { status: 409 });
  }

  for (let i = 0; i < orphans.length; i += 500) await del(orphans.slice(i, i + 500), { token });
  if (orphans.length) console.log(`sweep-uploads: removed ${orphans.length} unreferenced document file(s).`);
  return NextResponse.json({ checked: old, removed: orphans.length });
}
