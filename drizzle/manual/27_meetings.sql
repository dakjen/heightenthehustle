-- Meetings between a member and the team. A member asks, or the team schedules one directly.
-- Applied by: npm run db:apply
CREATE TABLE IF NOT EXISTS "meetings" (
  "id" serial PRIMARY KEY NOT NULL,
  "member_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "host_id" integer REFERENCES "users"("id") ON DELETE set null,
  "topic" text NOT NULL,
  "details" text,
  "preferred_times" text,
  "starts_at" timestamp with time zone,
  "duration_min" integer DEFAULT 30 NOT NULL,
  "location" text,
  "status" text DEFAULT 'requested' NOT NULL,
  "team_note" text,
  "created_by_id" integer REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "meetings_member_idx" ON "meetings" ("member_id");
CREATE INDEX IF NOT EXISTS "meetings_starts_idx" ON "meetings" ("starts_at");
