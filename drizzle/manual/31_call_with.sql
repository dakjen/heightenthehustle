-- Who on the team each call is with. One or more team members, chosen when the time is opened.
-- Applied by: npm run db:apply
ALTER TABLE "call_slots" ADD COLUMN IF NOT EXISTS "with_user_ids" integer[];
