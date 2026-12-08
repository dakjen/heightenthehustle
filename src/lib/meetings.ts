/**
 * Meeting reads. Fail-soft: if the table is not there yet (db:apply not run),
 * pages load as if there were no meetings.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { meetings, users } from "@/db/schema";
import { dateTime, dateToEastern } from "@/lib/pitch";

export const MEETING_LENGTHS = [15, 30, 45, 60, 90] as const;

export interface MeetingRow {
  id: number;
  memberId: number;
  memberName: string;
  memberEmail: string;
  memberBusiness: string | null;
  hostName: string | null;
  topic: string;
  details: string | null;
  preferredTimes: string | null;
  when: string; // "March 4, 2027, 10:00 AM EST" or ""
  date: string; // form values, Eastern
  time: string;
  durationMin: number;
  location: string | null;
  status: string;
  teamNote: string | null;
  isPast: boolean;
  asked: string;
}

async function soft<T>(what: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`Meetings: could not read ${what} (has db:apply been run?):`, error);
    return fallback;
  }
}

const member = alias(users, "meeting_member");
const host = alias(users, "meeting_host");

function rows(where?: ReturnType<typeof eq>) {
  return db
    .select({ m: meetings, memberName: member.name, memberEmail: member.email, memberBusiness: member.businessName, hostName: host.name })
    .from(meetings)
    .innerJoin(member, eq(member.id, meetings.memberId))
    .leftJoin(host, eq(host.id, meetings.hostId))
    .where(where)
    .orderBy(asc(meetings.startsAt), desc(meetings.createdAt));
}

type Raw = Awaited<ReturnType<typeof rows>>[number];

function toRow({ m, memberName, memberEmail, memberBusiness, hostName }: Raw, forTeam: boolean): MeetingRow {
  const form = dateToEastern(m.startsAt);
  const end = m.startsAt ? m.startsAt.getTime() + m.durationMin * 60_000 : 0;
  return {
    id: m.id, memberId: m.memberId, memberName, memberEmail, memberBusiness, hostName,
    topic: m.topic, details: m.details, preferredTimes: m.preferredTimes,
    when: dateTime(m.startsAt), date: form.date, time: form.time, durationMin: m.durationMin,
    location: m.location, status: m.status, teamNote: forTeam ? m.teamNote : null,
    isPast: Boolean(m.startsAt) && end < Date.now(),
    asked: m.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }),
  };
}

/** One member's own meetings. Never includes team notes. */
export function myMeetings(userId: number): Promise<MeetingRow[]> {
  return soft("your meetings", async () => (await rows(eq(meetings.memberId, userId))).map((r) => toRow(r, false)), []);
}

/** Every meeting, for the team. */
export function allMeetings(): Promise<MeetingRow[]> {
  return soft("meetings", async () => (await rows()).map((r) => toRow(r, true)), []);
}

/** Approved members, for the team's "schedule a meeting with" list. */
export function meetingMembers(): Promise<{ id: number; label: string }[]> {
  return soft("members", async () => {
    const list = await db.select({ id: users.id, name: users.name, businessName: users.businessName }).from(users)
      .where(and(eq(users.role, "external"), eq(users.status, "approved"))).orderBy(asc(users.name));
    return list.map((u) => ({ id: u.id, label: u.businessName ? `${u.name} (${u.businessName})` : u.name }));
  }, []);
}
