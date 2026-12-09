-- Every pitch application asks for a headshot and a business logo, both required.
-- Adds the two questions to each competition that has not happened yet and does not already have them.
-- New competitions get them when they are created (server-actions.ts).
-- Applied by: npm run db:apply
INSERT INTO "pitch_questions" ("competition_event_id", "position", "label", "help", "type", "required")
SELECT e."id", (SELECT coalesce(max(q."position"), 0) + 1 FROM "pitch_questions" q WHERE q."competition_event_id" = e."id"), 'Your headshot', 'A clear photo of you. JPG or PNG.', 'file', true
FROM "pitch_competition_events" e
WHERE (e."start_date" IS NULL OR e."start_date" >= now())
  AND NOT EXISTS (SELECT 1 FROM "pitch_questions" q WHERE q."competition_event_id" = e."id" AND lower(q."label") LIKE '%headshot%');

INSERT INTO "pitch_questions" ("competition_event_id", "position", "label", "help", "type", "required")
SELECT e."id", (SELECT coalesce(max(q."position"), 0) + 1 FROM "pitch_questions" q WHERE q."competition_event_id" = e."id"), 'Your business logo', 'JPG or PNG.', 'file', true
FROM "pitch_competition_events" e
WHERE (e."start_date" IS NULL OR e."start_date" >= now())
  AND NOT EXISTS (SELECT 1 FROM "pitch_questions" q WHERE q."competition_event_id" = e."id" AND lower(q."label") LIKE '%logo%');
