'use server';

import { db } from "@/db";
import { pitchCompetitionEvents, pitchQuestions, pitchSubmissions, businessToCompetition, pitchWinners, users } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { eq, inArray, sql } from "drizzle-orm";
import { getSession } from "@/app/login/actions";
import { isStaff } from "@/lib/auth";
import { w9StatusFor } from "@/lib/documents";
import type { W9Status } from "@/lib/document-rules";
import { pitchPhase, type PitchPhase } from "@/lib/pitch";
import { applicationCounts, settingsByEvent } from "@/lib/pitch-data";

// Only what the pages show. A whole user row would carry the password hash to the browser.
const submitterColumns = { id: true, name: true, email: true } as const;

export async function createPitchCompetitionEvent(event: {
  name: string;
  description?: string;
  startDate?: Date;
  endDate?: Date;
}) {
  const session = await getSession();
  if (!session || !session.user || session.user.role !== 'admin') {
    throw new Error("Unauthorized: Only admins can create competition events.");
  }

  const name = event.name?.trim();
  if (!name) throw new Error("Give the competition a name.");
  const startDate = event.startDate ? new Date(event.startDate) : undefined;
  if (startDate && Number.isNaN(startDate.getTime())) throw new Error("That date isn't valid.");

  const [created] = await db.insert(pitchCompetitionEvents).values({
    name,
    description: event.description?.trim() || undefined,
    startDate,
    endDate: event.endDate ? new Date(event.endDate) : startDate,
    createdById: session.user.id,
  }).returning({ id: pitchCompetitionEvents.id });

  // Every application asks for a headshot and a logo. The team can change these with the other questions.
  await db.insert(pitchQuestions).values([
    { competitionEventId: created.id, position: 1, label: "Your headshot", help: "A clear photo of you. JPG or PNG.", type: "file", required: true },
    { competitionEventId: created.id, position: 2, label: "Your business logo", help: "JPG or PNG.", type: "file", required: true },
  ]).catch((error) => console.warn("Could not add the headshot and logo questions:", error));

  revalidatePath("/dashboard/admin/pitch-competition");
}

export async function getPitchCompetitionEvents() {
  return await db.query.pitchCompetitionEvents.findMany({
    // Newest event first by event date; undated ones last.
    orderBy: (events, { desc, sql }) => [sql`${events.startDate} DESC NULLS LAST`, desc(events.createdAt)],
  });
}

export async function getPitchSubmissionsForEvent(eventId: number) {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return []; // staff only
  const submissions = await db.query.pitchSubmissions.findMany({
    where: eq(pitchSubmissions.competitionEventId, eventId),
    with: {
      user: { columns: submitterColumns },
    },
    orderBy: (submissions, { desc }) => [desc(submissions.submittedAt)],
  });
  // Prize money needs a W-9, so show each submitter's standing (status only, never the file).
  const w9 = await w9StatusFor([...new Set(submissions.map((s) => s.userId))]).catch((error) => {
    console.error("w9StatusFor failed (run `npm run db:apply`?):", error);
    return {} as Record<number, W9Status>;
  });
  return submissions.map((s) => ({ ...s, w9Status: w9[s.userId] ?? "missing" }));
}

export async function getSubmissionById(submissionId: number) {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return null; // staff only
  const submission = await db.query.pitchSubmissions.findFirst({
    where: eq(pitchSubmissions.id, submissionId),
    with: {
      user: { columns: submitterColumns },
    },
  });
  if (!submission) return null;
  const w9 = await w9StatusFor([submission.userId]).catch((error) => {
    console.error("w9StatusFor failed (run `npm run db:apply`?):", error);
    return {} as Record<number, W9Status>;
  });
  return { ...submission, w9Status: w9[submission.userId] ?? "missing" };
}

// ---------------------------------------------------------------------------
// Read-only dashboard data
// ---------------------------------------------------------------------------

export type PitchEventSummary = {
  id: number;
  name: string;
  description: string | null;
  startDate: Date | null;
  endDate: Date | null;
  /** Members who named this competition on their account request or intake form. */
  signedUp: number;
  submissions: number;
  /** Businesses recorded against the competition, and how many of those are marked as winners. */
  businesses: number;
  chosen: number;
  isPast: boolean;
  /** draft / upcoming / open / closed / past */
  phase: PitchPhase;
  location: string | null;
  eventTime: string | null;
  applications: number;
  accepted: number;
  applicationsOpenAt: Date | null;
  applicationsCloseAt: Date | null;
};

/** A competition is past once its (end) date is before today. Undated ones count as upcoming. */
function isPastEvent(event: { startDate: Date | null; endDate: Date | null }): boolean {
  const last = event.endDate ?? event.startDate;
  if (!last) return false;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return new Date(last).getTime() < startOfToday.getTime();
}

/** Ids of the members linked to each competition (account request + intake form), de-duplicated. */
async function memberIdsByEvent(): Promise<Map<number, number[]>> {
  const result = await db.execute(sql`
    SELECT s.event_id AS "eventId", array_agg(DISTINCT s.user_id) AS "userIds"
    FROM (
      SELECT u.id AS user_id, unnest(u.pitch_event_ids) AS event_id FROM users u WHERE u.status <> 'rejected'
      UNION
      SELECT f.user_id, unnest(f.pitch_event_ids) FROM client_intake_forms f
    ) s
    GROUP BY s.event_id
  `);
  const map = new Map<number, number[]>();
  for (const row of result.rows as { eventId: number; userIds: number[] }[]) {
    map.set(Number(row.eventId), (row.userIds ?? []).map(Number));
  }
  return map;
}

/** Winners per competition. Returns nothing (rather than failing the page) if the winners table isn't there yet. */
async function winnersFor(eventId?: number) {
  try {
    return await db.query.pitchWinners.findMany({
      where: eventId ? eq(pitchWinners.competitionEventId, eventId) : undefined,
      with: { user: { columns: { name: true, email: true } } },
      orderBy: (w, { asc }) => [asc(w.place)],
    });
  } catch (error) {
    console.warn("Pitch winners could not be read (has db:apply been run?):", error);
    return [];
  }
}

/** Every competition with its headline numbers, split into upcoming and past. Staff only. */
export async function getPitchDashboard(): Promise<{ upcoming: PitchEventSummary[]; past: PitchEventSummary[] } | null> {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return null;

  const [events, winners, settings, appCounts, members, submissionRows, businessRows] = await Promise.all([
    db.query.pitchCompetitionEvents.findMany(),
    winnersFor(),
    settingsByEvent(),
    applicationCounts(),
    memberIdsByEvent(),
    db.select({ eventId: pitchSubmissions.competitionEventId, count: sql<number>`count(*)::int` })
      .from(pitchSubmissions).groupBy(pitchSubmissions.competitionEventId),
    db.select({
      eventId: businessToCompetition.competitionEventId,
      count: sql<number>`count(*)::int`,
      chosen: sql<number>`count(*) filter (where ${businessToCompetition.status} = 'winner')::int`,
    }).from(businessToCompetition).groupBy(businessToCompetition.competitionEventId),
  ]);

  const submissionsBy = new Map(submissionRows.map((r) => [r.eventId, r.count]));
  const businessesBy = new Map(businessRows.map((r) => [r.eventId, r]));

  const all: PitchEventSummary[] = events.map((e) => ({
    id: e.id,
    name: e.name,
    description: e.description,
    startDate: e.startDate,
    endDate: e.endDate,
    signedUp: members.get(e.id)?.length ?? 0,
    submissions: submissionsBy.get(e.id) ?? 0,
    businesses: businessesBy.get(e.id)?.count ?? 0,
    chosen: winners.filter((w) => w.competitionEventId === e.id).length + (businessesBy.get(e.id)?.chosen ?? 0),
    isPast: isPastEvent(e),
    phase: pitchPhase(e, settings.get(e.id)),
    location: settings.get(e.id)?.location ?? null,
    eventTime: settings.get(e.id)?.eventTime ?? null,
    applications: appCounts.get(e.id)?.total ?? 0,
    accepted: appCounts.get(e.id)?.accepted ?? 0,
    applicationsOpenAt: settings.get(e.id)?.applicationsOpenAt ?? null,
    applicationsCloseAt: settings.get(e.id)?.applicationsCloseAt ?? null,
  }));

  const time = (e: PitchEventSummary) => (e.startDate ? new Date(e.startDate).getTime() : Number.POSITIVE_INFINITY);
  return {
    // Soonest first, undated last. Most recent past one first.
    upcoming: all.filter((e) => !e.isPast).sort((a, b) => time(a) - time(b)),
    past: all.filter((e) => e.isPast).sort((a, b) => time(b) - time(a)),
  };
}

/** Everything recorded about one competition, for the read-only detail page. Staff only. */
export async function getPitchEventDetail(eventId: number) {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return null;

  const event = await db.query.pitchCompetitionEvents.findFirst({ where: eq(pitchCompetitionEvents.id, eventId) });
  if (!event) return null;

  const memberIds = (await memberIdsByEvent()).get(eventId) ?? [];
  const [winners, people, submissions, businesses] = await Promise.all([
    winnersFor(eventId),
    memberIds.length
      ? db.query.users.findMany({
          where: inArray(users.id, memberIds),
          columns: { id: true, name: true, email: true, phone: true, businessName: true, status: true },
          orderBy: (u, { asc }) => [asc(u.name)],
        })
      : Promise.resolve([]),
    db.query.pitchSubmissions.findMany({
      where: eq(pitchSubmissions.competitionEventId, eventId),
      with: { user: { columns: { name: true, email: true } } },
      orderBy: (s, { desc }) => [desc(s.submittedAt)],
    }),
    db.query.businessToCompetition.findMany({
      where: eq(businessToCompetition.competitionEventId, eventId),
      with: { business: { columns: { id: true, businessName: true, ownerName: true } } },
    }),
  ]);

  return { event, isPast: isPastEvent(event), winners, people, submissions, businesses };
}
