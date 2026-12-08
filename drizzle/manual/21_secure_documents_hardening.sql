-- Secure documents hardening. Applied by: npm run db:apply
-- Adds: the sensitive-documents permission, review status on documents, the
-- access log, and foreign keys that let members, businesses and staff be
-- deleted without leaving files behind. Every statement is safe to re-run.

-- Staff add-on: open W-9s, IDs and financials. Off for everyone until an admin grants it.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "can_view_sensitive_documents" boolean DEFAULT false NOT NULL;

-- Review status (verified / rejected) with who did it and a note for the member.
CREATE TYPE "public"."document_status" AS ENUM('received', 'verified', 'rejected');
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "status" "document_status" DEFAULT 'received' NOT NULL;
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "reviewed_by_id" integer;
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "review_note" text;

-- Deleting a business only untags its documents; they still belong to the member.
-- The table may have been created by 05_documents.sql or by drizzle push, so drop either constraint name.
ALTER TABLE "documents" DROP CONSTRAINT IF EXISTS "documents_business_id_fkey";
ALTER TABLE "documents" DROP CONSTRAINT IF EXISTS "documents_business_id_businesses_id_fk";
ALTER TABLE "documents" ADD CONSTRAINT "documents_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE set null;

-- Deleting a staff account keeps the documents they uploaded or reviewed for members.
ALTER TABLE "documents" ALTER COLUMN "uploaded_by_id" DROP NOT NULL;
ALTER TABLE "documents" DROP CONSTRAINT IF EXISTS "documents_uploaded_by_id_fkey";
ALTER TABLE "documents" DROP CONSTRAINT IF EXISTS "documents_uploaded_by_id_users_id_fk";
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE set null;
ALTER TABLE "documents" DROP CONSTRAINT IF EXISTS "documents_reviewed_by_id_users_id_fk";
ALTER TABLE "documents" ADD CONSTRAINT "documents_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE set null;

-- One row per stored file, so deleting one document can never remove a file another row still points at.
CREATE UNIQUE INDEX IF NOT EXISTS "documents_blob_pathname_idx" ON "documents" ("blob_pathname");
CREATE INDEX IF NOT EXISTS "documents_owner_idx" ON "documents" ("owner_id");
CREATE INDEX IF NOT EXISTS "documents_kind_idx" ON "documents" ("kind");

-- Access log. No foreign keys on purpose: the trail outlives the document, its owner and the viewer.
CREATE TYPE "public"."document_action" AS ENUM('upload', 'view', 'download', 'verify', 'reject', 'delete', 'denied');
CREATE TABLE IF NOT EXISTS "document_access_log" (
  "id" serial PRIMARY KEY NOT NULL,
  "document_id" integer NOT NULL,
  "owner_id" integer NOT NULL,
  "kind" "document_kind" NOT NULL,
  "action" "document_action" NOT NULL,
  "actor_id" integer NOT NULL,
  "actor_name" text NOT NULL,
  "ip" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "document_access_log_document_idx" ON "document_access_log" ("document_id");
CREATE INDEX IF NOT EXISTS "document_access_log_owner_idx" ON "document_access_log" ("owner_id");
CREATE INDEX IF NOT EXISTS "document_access_log_created_idx" ON "document_access_log" ("created_at");
CREATE INDEX IF NOT EXISTS "document_access_log_actor_created_idx" ON "document_access_log" ("actor_id", "created_at");
