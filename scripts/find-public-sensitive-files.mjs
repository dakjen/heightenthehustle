// Lists blobs in the PUBLIC Vercel Blob store whose names look like a W-9,
// SSN card, EIN letter, passport or driver's license, so anything uploaded
// before public uploads started refusing them can be moved to the member's
// private documents store. Read-only: it never changes or deletes.
// Usage: node scripts/find-public-sensitive-files.mjs
// Needs BLOB_READ_WRITE_TOKEN (the public store) in .env.local, and Node 22.18+ (it imports a .ts module).
import { list } from "@vercel/blob";
import dotenv from "dotenv";
import { looksLikeSensitiveFile } from "../src/lib/document-rules.ts";

dotenv.config({ path: ".env.local" });
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is not set (check .env.local)");
  process.exit(1);
}

// Private folders are expected to hold these files; everything else is public.
const PRIVATE = ["documents/", "submissions/", "uploads/document/", "uploads/sensitive-document/", "uploads/submission/"];

let scanned = 0;
const hits = [];
let cursor;
do {
  const page = await list({ cursor, limit: 1000 });
  for (const blob of page.blobs) {
    scanned++;
    if (PRIVATE.some((p) => blob.pathname.startsWith(p))) continue;
    if (looksLikeSensitiveFile(blob.pathname)) hits.push(blob);
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);

console.log(`Scanned ${scanned} file(s); ${hits.length} public file(s) look sensitive.`);
for (const b of hits) console.log(`${b.uploadedAt.toISOString().slice(0, 10)}  ${b.pathname}\n            ${b.url}`);
if (hits.length) {
  console.log("\nFor each one: upload it to that member's documents (Member Documents > Upload on behalf of…), remove it from their business page, then delete the public file.");
}
