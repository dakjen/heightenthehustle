-- Pitch competition command center: per-competition settings, application questions,
-- member applications (with private files) and event photos. Applied by: npm run db:apply
CREATE TABLE IF NOT EXISTS "pitch_event_settings" (
  "competition_event_id" integer PRIMARY KEY NOT NULL REFERENCES "pitch_competition_events"("id") ON DELETE cascade,
  "location" text,
  "event_time" text,
  "is_published" boolean DEFAULT false NOT NULL,
  "applications_open_at" timestamp with time zone,
  "applications_close_at" timestamp with time zone,
  "application_intro" text,
  "schedule" text,
  "deck_due_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "pitch_questions" (
  "id" serial PRIMARY KEY NOT NULL,
  "competition_event_id" integer NOT NULL REFERENCES "pitch_competition_events"("id") ON DELETE cascade,
  "position" integer DEFAULT 0 NOT NULL,
  "label" text NOT NULL,
  "help" text,
  "type" text DEFAULT 'short' NOT NULL,
  "options" text[],
  "required" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "pitch_questions_event_idx" ON "pitch_questions" ("competition_event_id", "position");

CREATE TABLE IF NOT EXISTS "pitch_applications" (
  "id" serial PRIMARY KEY NOT NULL,
  "competition_event_id" integer NOT NULL REFERENCES "pitch_competition_events"("id") ON DELETE cascade,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "business_id" integer REFERENCES "businesses"("id") ON DELETE set null,
  "business_name" text NOT NULL,
  "status" text DEFAULT 'submitted' NOT NULL,
  "answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_by_id" integer REFERENCES "users"("id") ON DELETE set null,
  "team_notes" text,
  "chosen_notified_at" timestamp with time zone,
  "schedule_sent_at" timestamp with time zone,
  "deck_file_name" text,
  "deck_content_type" text,
  "deck_size_bytes" integer,
  "deck_blob_pathname" text,
  "deck_submitted_at" timestamp with time zone
);
CREATE UNIQUE INDEX IF NOT EXISTS "pitch_applications_event_user_idx" ON "pitch_applications" ("competition_event_id", "user_id");

CREATE TABLE IF NOT EXISTS "pitch_application_files" (
  "id" serial PRIMARY KEY NOT NULL,
  "application_id" integer NOT NULL REFERENCES "pitch_applications"("id") ON DELETE cascade,
  "question_id" integer REFERENCES "pitch_questions"("id") ON DELETE set null,
  "label" text NOT NULL,
  "file_name" text NOT NULL,
  "content_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "blob_pathname" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "pitch_application_files_app_idx" ON "pitch_application_files" ("application_id");

CREATE TABLE IF NOT EXISTS "pitch_photos" (
  "id" serial PRIMARY KEY NOT NULL,
  "competition_event_id" integer NOT NULL REFERENCES "pitch_competition_events"("id") ON DELETE cascade,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "url" text NOT NULL,
  "file_name" text NOT NULL,
  "caption" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "pitch_photos_event_idx" ON "pitch_photos" ("competition_event_id");
