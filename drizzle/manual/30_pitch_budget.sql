-- Budget for a pitch competition: sponsorships (money coming in), expenses and prizes (money going out).
-- Also holds the Documents tab: links to files and folders kept elsewhere, such as pitch decks in Box.
-- Team only. Amounts are whole cents.
-- Applied by: npm run db:apply
CREATE TABLE IF NOT EXISTS "pitch_budget_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "competition_event_id" integer NOT NULL REFERENCES "pitch_competition_events"("id") ON DELETE cascade,
  "kind" text NOT NULL,
  "name" text NOT NULL,
  "amount_cents" integer DEFAULT 0 NOT NULL,
  "is_settled" boolean DEFAULT false NOT NULL,
  "link_url" text,
  "notes" text,
  "created_by_id" integer REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "pitch_budget_items_event_idx" ON "pitch_budget_items" ("competition_event_id");
