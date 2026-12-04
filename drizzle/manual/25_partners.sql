-- Partners shown on the Resources page, and referrals of members to those partners. Applied by: npm run db:apply
CREATE TABLE IF NOT EXISTS "partners" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "specialty" text,
  "description" text,
  "url" text,
  "contact_name" text,
  "contact_email" text,
  "contact_user_id" integer REFERENCES "users"("id") ON DELETE set null,
  "accepts_referrals" boolean DEFAULT true NOT NULL,
  "is_published" boolean DEFAULT false NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "partner_referrals" (
  "id" serial PRIMARY KEY NOT NULL,
  "partner_id" integer NOT NULL REFERENCES "partners"("id") ON DELETE cascade,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "business_id" integer REFERENCES "businesses"("id") ON DELETE set null,
  "business_name" text NOT NULL,
  "message" text,
  "status" text DEFAULT 'requested' NOT NULL,
  "team_note" text,
  "partner_note" text,
  "sent_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "partner_referrals_partner_idx" ON "partner_referrals" ("partner_id");
CREATE INDEX IF NOT EXISTS "partner_referrals_user_idx" ON "partner_referrals" ("user_id");

-- QuickBooks: a link-only partner (members go straight to the site, no referral request).
INSERT INTO "partners" ("name", "specialty", "description", "url", "accepts_referrals", "is_published", "position")
SELECT 'QuickBooks', 'Accounting software', 'The bookkeeping software used in the Getting Paid & Staying Paid course: invoices, expenses, and a profit and loss report.', 'https://quickbooks.intuit.com/partners/affiliates?cid=par_pim_53zTUywV0Vpg', false, true, 1
WHERE NOT EXISTS (SELECT 1 FROM "partners" WHERE "name" = 'QuickBooks');

-- Swap the earlier QuickBooks link for the Heighten The Hustle one, if the old one was already loaded.
UPDATE "partners" SET "url" = 'https://quickbooks.intuit.com/partners/affiliates?cid=par_pim_53zTUywV0Vpg'
WHERE "name" = 'QuickBooks' AND "url" = 'https://quickbooks.intuit.com/partners/affiliates?cid=par_pim_wR4eIy0JEqvC';
