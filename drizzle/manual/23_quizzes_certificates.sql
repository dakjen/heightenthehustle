-- Lesson quizzes, members' quiz results, and course completion certificates. Applied by: npm run db:apply
CREATE TABLE IF NOT EXISTS "lesson_quizzes" (
  "lesson_id" integer PRIMARY KEY NOT NULL REFERENCES "lessons"("id") ON DELETE cascade,
  "questions" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "quiz_results" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "lesson_id" integer NOT NULL REFERENCES "lessons"("id") ON DELETE cascade,
  "score" integer NOT NULL,
  "total" integer NOT NULL,
  "passed" boolean NOT NULL,
  "attempts" integer DEFAULT 1 NOT NULL,
  "taken_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "quiz_results_user_lesson_idx" ON "quiz_results" ("user_id", "lesson_id");

CREATE TABLE IF NOT EXISTS "certificates" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "class_id" integer NOT NULL REFERENCES "classes"("id") ON DELETE cascade,
  "code" text NOT NULL UNIQUE,
  "recipient_name" text NOT NULL,
  "course_title" text NOT NULL,
  "lesson_count" integer NOT NULL,
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "certificates_user_class_idx" ON "certificates" ("user_id", "class_id");
