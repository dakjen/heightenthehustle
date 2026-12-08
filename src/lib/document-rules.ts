/**
 * Rules about member documents that both the browser and the server need.
 *
 * Plain constants only, no server imports, so client components can use them.
 * Who may open what lives in src/lib/documents.ts.
 */

/**
 * Kinds that carry a tax id, SSN, government ID or a member's finances. Only the
 * owner, admins and staff holding `canViewSensitiveDocuments` can open these,
 * and every open is logged.
 */
export const SENSITIVE_DOCUMENT_KINDS: readonly string[] = ["W-9", "ID / Verification", "Financials"];

export function isSensitiveKind(kind: string): boolean {
  return SENSITIVE_DOCUMENT_KINDS.includes(kind);
}

/**
 * Sensitive kinds that must also be a PDF or a photo (checked from the bytes).
 * Financials stay open to spreadsheets, so they use the ordinary private upload.
 */
const PDF_OR_PHOTO_KINDS: readonly string[] = ["W-9", "ID / Verification"];

export function needsPdfOrPhoto(kind: string): boolean {
  return PDF_OR_PHOTO_KINDS.includes(kind);
}

export const SENSITIVE_MAX_BYTES = 15 * 1024 * 1024; // 15 MB: plenty for a scan or a phone photo

/** A W-9 or ID is a PDF or a photo of one. The bytes are checked too (see sniffFileType). */
export const SENSITIVE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"];

/** `accept` for the file picker when a sensitive kind is chosen. */
export const SENSITIVE_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif,application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif";

/**
 * Types the download route may show in the browser. Everything else is always
 * sent as an attachment, so nothing a member uploads can run as a page on our domain.
 */
export const INLINE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"]);

/** The IRS page with the current blank W-9 and its instructions. */
export const IRS_W9_URL = "https://www.irs.gov/forms-pubs/about-form-w-9";

export type DocumentStatus = "received" | "verified" | "rejected";

/** A member's W-9 standing: their best W-9 on file, or "missing". */
export type W9Status = DocumentStatus | "missing";

/** A member's standing from the statuses of their W-9s: verified beats waiting for review beats rejected. */
export function bestW9Status(statuses: DocumentStatus[]): W9Status {
  if (statuses.includes("verified")) return "verified";
  if (statuses.includes("received")) return "received";
  return statuses.length ? "rejected" : "missing";
}

export const W9_STATUS_LABEL: Record<W9Status, string> = {
  verified: "W-9 verified",
  received: "W-9 waiting for review",
  rejected: "W-9 needs a new copy",
  missing: "No W-9",
};

/**
 * True for file names that look like a W-9, SSN card, EIN letter, passport or
 * driver's license. Public uploads (logos, business materials) refuse these,
 * so a tax form can't end up at a public link by mistake.
 */
export function looksLikeSensitiveFile(name: string): boolean {
  const n = name.toLowerCase();
  return /(^|[^a-z0-9])(f?w[\s_-]?9|ssn|social[\s_-]*security|ein[\s_-]*letter|cp[\s_-]*575|passport|driver'?s?[\s_-]*licen[cs]e)([^a-z0-9]|$)/.test(n);
}

export const SENSITIVE_FILE_MESSAGE =
  "This looks like a W-9 or an ID. Upload it to My Documents instead, where it's kept private.";
