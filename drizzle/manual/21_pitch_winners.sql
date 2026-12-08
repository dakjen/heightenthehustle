-- Pitch competition winners (who was chosen, and their place). Applied by: npm run db:apply
-- A winner does not need a portal account or a business profile, so the business name is stored here.
CREATE TABLE IF NOT EXISTS "pitch_winners" (
  "id" serial PRIMARY KEY NOT NULL,
  "competition_event_id" integer NOT NULL REFERENCES "pitch_competition_events"("id") ON DELETE cascade,
  "place" integer NOT NULL,
  "business_name" text NOT NULL,
  "user_id" integer REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "pitch_winners_event_place_idx" ON "pitch_winners" ("competition_event_id", "place");

-- 2026 Cleveland (Hough) Pitch Competition, Oct. 24, 2026. Safe to re-run.
INSERT INTO "pitch_winners" ("competition_event_id", "place", "business_name", "user_id")
SELECT e."id", w."place", w."business_name", (SELECT u."id" FROM "users" u WHERE u."business_name" = w."account_business" ORDER BY u."id" LIMIT 1)
FROM "pitch_competition_events" e
CROSS JOIN (VALUES
  (1, '101 Auto', NULL),
  (2, 'Soul City Bar-B-Que', 'Soul City Bar-B-Que'),
  (3, 'Designs By Jessie James', 'Designs By Jessie James'),
  (4, 'Societal Heights Marketing Agency', 'Societal Heights Marketing Agency')
) AS w("place", "business_name", "account_business")
WHERE e."name" LIKE '2026 Cleveland Pitch Competition%'
ON CONFLICT ("competition_event_id", "place") DO NOTHING;

-- 2026 Deanwood Pitch Competition (Washington, DC), Sept. 26, 2026. Safe to re-run.
-- 2nd and 3rd place are as Dakotah recalled them on 2026-12-01 and still need confirming.
INSERT INTO "pitch_winners" ("competition_event_id", "place", "business_name", "user_id")
SELECT e."id", w."place", w."business_name", (SELECT u."id" FROM "users" u WHERE lower(u."business_name") = lower(w."account_business") ORDER BY u."id" LIMIT 1)
FROM "pitch_competition_events" e
CROSS JOIN (VALUES
  (1, 'Lotts of Luv', 'Lotts of Luv'),
  (2, 'Breaking Cycles', NULL),
  (3, 'D''OAJIE Waste', 'D''OAJIE WASTE'),
  (4, 'Noir Enterprise', 'Noir enterprise')
) AS w("place", "business_name", "account_business")
WHERE e."name" LIKE '2026 Deanwood Pitch Competition%'
ON CONFLICT ("competition_event_id", "place") DO NOTHING;

-- Dr. Diane Linston (Cleveland Cut and Sew) was not in the Deanwood competition. Unlink her from it.
UPDATE "users" u SET "pitch_event_ids" = NULLIF(array_remove(u."pitch_event_ids", e."id"), '{}')
FROM "pitch_competition_events" e
WHERE e."name" LIKE '2026 Deanwood Pitch Competition%' AND u."business_name" = 'Cleveland Cut and Sew' AND e."id" = ANY(u."pitch_event_ids");
