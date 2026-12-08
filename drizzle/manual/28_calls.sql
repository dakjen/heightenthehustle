-- Calls with the team, in three places: before a pitch competition, on a support request, and for a class.
-- The team posts open times and a member books one, or the team posts one time for the whole group.
-- video_* and calendar_* columns are empty for now: they are where Zoom and Google Calendar plug in later.
-- Applied by: npm run db:apply
CREATE TABLE IF NOT EXISTS "call_slots" (
  "id" serial PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "ref_id" integer NOT NULL,
  "host_id" integer REFERENCES "users"("id") ON DELETE set null,
  "starts_at" timestamp with time zone NOT NULL,
  "duration_min" integer DEFAULT 30 NOT NULL,
  "is_group" boolean DEFAULT false NOT NULL,
  "location" text,
  "note" text,
  "video_provider" text,
  "video_meeting_id" text,
  "video_join_url" text,
  "calendar_provider" text,
  "calendar_event_id" text,
  "cancelled_at" timestamp with time zone,
  "created_by_id" integer REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "call_slots_ref_idx" ON "call_slots" ("kind", "ref_id");
CREATE INDEX IF NOT EXISTS "call_slots_starts_idx" ON "call_slots" ("starts_at");

CREATE TABLE IF NOT EXISTS "call_bookings" (
  "id" serial PRIMARY KEY NOT NULL,
  "slot_id" integer NOT NULL REFERENCES "call_slots"("id") ON DELETE cascade,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "calendar_event_id" text,
  "cancelled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "call_bookings_slot_idx" ON "call_bookings" ("slot_id");
CREATE INDEX IF NOT EXISTS "call_bookings_user_idx" ON "call_bookings" ("user_id");
