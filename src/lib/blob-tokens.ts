/**
 * Vercel Blob store tokens.
 *
 * Vercel Blob stores are strictly public OR private (chosen when the store is
 * created; one store cannot hold both). Public assets (logos, profile photos,
 * business & course materials) use `BLOB_READ_WRITE_TOKEN`, while private
 * files (member documents, W-9s, IDs, homework submissions) use
 * `PRIVATE_BLOB_READ_WRITE_TOKEN`.
 */

export function publicBlobToken(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not set.");
  }
  return token;
}

export function privateBlobToken(): string {
  const token = process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error(
      "PRIVATE_BLOB_READ_WRITE_TOKEN is not set. Create a Private Vercel Blob store and add its token to your environment.",
    );
  }
  return token;
}

export function blobToken(access: "public" | "private"): string {
  return access === "private" ? privateBlobToken() : publicBlobToken();
}
