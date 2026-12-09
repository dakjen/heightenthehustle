/**
 * Database reads for pitch competitions, shared by the admin command center
 * and the member pages. Every read of the newer tables is fail-soft: if the
 * tables are not there yet (db:apply not run), pages still load without them.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  pitchApplications, pitchBudgetItems, pitchCompetitionEvents, pitchEventSettings, pitchPhotos, pitchQuestions, users,
  type PitchBudgetItem, type PitchEventSettings, type PitchQuestion,
} from "@/db/schema";
import { pitchPhase, type PitchPhase } from "@/lib/pitch";

async function soft<T>(what: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`Pitch: could not read ${what} (has db:apply been run?):`, error);
    return fallback;
  }
}

export async function settingsByEvent(): Promise<Map<number, PitchEventSettings>> {
  const rows = await soft("settings", () => db.select().from(pitchEventSettings), [] as PitchEventSettings[]);
  return new Map(rows.map((r) => [r.competitionEventId, r]));
}

export async function settingsFor(eventId: number): Promise<PitchEventSettings | null> {
  const rows = await soft("settings", () => db.select().from(pitchEventSettings).where(eq(pitchEventSettings.competitionEventId, eventId)), [] as PitchEventSettings[]);
  return rows[0] ?? null;
}

export async function questionsFor(eventId: number): Promise<PitchQuestion[]> {
  return soft("questions", () => db.select().from(pitchQuestions).where(eq(pitchQuestions.competitionEventId, eventId)).orderBy(asc(pitchQuestions.position), asc(pitchQuestions.id)), [] as PitchQuestion[]);
}

/** Applications per competition: total, and how many are accepted. */
export async function applicationCounts(): Promise<Map<number, { total: number; accepted: number }>> {
  const rows = await soft("applications", () =>
    db.select({
      eventId: pitchApplications.competitionEventId,
      total: sql<number>`count(*)::int`,
      accepted: sql<number>`count(*) filter (where ${pitchApplications.status} = 'accepted')::int`,
    }).from(pitchApplications).groupBy(pitchApplications.competitionEventId), [] as { eventId: number; total: number; accepted: number }[]);
  return new Map(rows.map((r) => [r.eventId, { total: r.total, accepted: r.accepted }]));
}

export async function applicationsFor(eventId: number) {
  return soft("applications", () =>
    db.query.pitchApplications.findMany({
      where: eq(pitchApplications.competitionEventId, eventId),
      with: {
        user: { columns: { id: true, name: true, email: true, phone: true } },
        business: true,
        files: true,
      },
      orderBy: [desc(pitchApplications.submittedAt)],
    }), []);
}

export async function myApplication(eventId: number, userId: number) {
  return soft("application", () =>
    db.query.pitchApplications.findFirst({
      where: and(eq(pitchApplications.competitionEventId, eventId), eq(pitchApplications.userId, userId)),
      with: { files: true },
    }), undefined);
}

export async function myApplications(userId: number) {
  return soft("applications", () => db.select().from(pitchApplications).where(eq(pitchApplications.userId, userId)), []);
}

export async function photosFor(eventId: number) {
  return soft("photos", () =>
    db.query.pitchPhotos.findMany({
      where: eq(pitchPhotos.competitionEventId, eventId),
      with: { user: { columns: { name: true } } },
      orderBy: [desc(pitchPhotos.createdAt)],
    }), []);
}

export async function photoCounts(): Promise<Map<number, number>> {
  const rows = await soft("photos", () =>
    db.select({ eventId: pitchPhotos.competitionEventId, n: sql<number>`count(*)::int` }).from(pitchPhotos).groupBy(pitchPhotos.competitionEventId), [] as { eventId: number; n: number }[]);
  return new Map(rows.map((r) => [r.eventId, r.n]));
}

/** Events with their settings and phase. `ids` narrows the list. */
export async function eventsWithPhase(ids?: number[]) {
  if (ids && ids.length === 0) return [];
  const [events, settings] = await Promise.all([
    db.select().from(pitchCompetitionEvents).where(ids ? inArray(pitchCompetitionEvents.id, ids) : undefined),
    settingsByEvent(),
  ]);
  return events.map((event) => {
    const s = settings.get(event.id) ?? null;
    return { event, settings: s, phase: pitchPhase(event, s) as PitchPhase };
  });
}

/** Was this member part of the competition (applied, or named it on their account request or intake form)? */
export async function tookPart(eventId: number, userId: number): Promise<boolean> {
  if (await myApplication(eventId, userId)) return true;
  const me = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { pitchEventIds: true } });
  return Boolean(me?.pitchEventIds?.includes(eventId));
}

/** Sponsorships and expenses for one competition, oldest first. */
export async function budgetFor(eventId: number): Promise<PitchBudgetItem[]> {
  return soft("budget", () => db.select().from(pitchBudgetItems).where(eq(pitchBudgetItems.competitionEventId, eventId)).orderBy(asc(pitchBudgetItems.id)), [] as PitchBudgetItem[]);
}
