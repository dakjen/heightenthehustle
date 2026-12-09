/**
 * Calls with the team: reads and rules. Fail-soft: if the tables are not there yet
 * (db:apply not run), pages load as if there were no calls.
 */
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { callBookings, callSlots, classes, enrollments, pitchApplications, pitchCompetitionEvents, supportRequests, users } from "@/db/schema";
import { dateTime, eventTitle } from "@/lib/pitch";

export const CALL_KINDS = ["review", "pitch", "support", "class"] as const;
export type CallKind = (typeof CALL_KINDS)[number];
export const CALL_KIND_LABEL: Record<string, string> = { review: "Application review meeting", pitch: "Pitch prep call", support: "Support call", class: "Class call" };
/** Application review meetings are 15 minutes, with Brittni and Dakotah. */
export const REVIEW_MINUTES = 15;
/** Applicants can book a review meeting until their application is declined. */
const REVIEWABLE = ["submitted", "waitlisted", "accepted"];
export const CALL_LENGTHS = [15, 20, 30, 45, 60, 90] as const;

export interface CallView {
  slotId: number;
  kind: string;
  refId: number;
  kindLabel: string;
  context: string; // "2027 Cleveland Pitch Competition", a support request subject, or a course title
  when: string;
  startsAt: string;
  durationMin: number;
  where: string | null; // join link, phone or address
  hostName: string | null;
  note: string | null;
  isGroup: boolean;
  isPast: boolean;
  taken: boolean; // someone has it (one-person calls)
  myBookingId: number | null;
  booked: { name: string; email: string; business: string | null }[]; // team view only
}

async function soft<T>(what: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`Calls: could not read ${what} (has db:apply been run?):`, error);
    return fallback;
  }
}

const key = (kind: string, refId: number) => `${kind}:${refId}`;

/** The team members a call is with. Older times only have the person who opened them. */
export const withIds = (slot: { withUserIds: number[] | null; hostId: number | null }): number[] =>
  slot.withUserIds?.length ? slot.withUserIds : slot.hostId != null ? [slot.hostId] : [];
/** "Ann", "Ann and Ben", "Ann, Ben and Cy". */
export const nameList = (names: string[]) => (names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Team members who can be on a call, for the "who is the call with" choice. */
export function teamMembers(): Promise<{ id: number; name: string }[]> {
  return soft("the team", async () => {
    const rows = await db.select({ id: users.id, name: users.name, role: users.role }).from(users).where(inArray(users.role, ["admin", "internal"])).orderBy(asc(users.name));
    return rows.map((r) => ({ id: r.id, name: r.name }));
  }, []);
}

/** Who may see and book calls for this pitch competition, support request or class. */
export async function eligibleUserIds(kind: string, refId: number): Promise<number[]> {
  if (kind === "review") {
    const rows = await db.select({ id: pitchApplications.userId }).from(pitchApplications).where(and(eq(pitchApplications.competitionEventId, refId), inArray(pitchApplications.status, REVIEWABLE)));
    return rows.map((r) => r.id);
  }
  if (kind === "pitch") {
    const rows = await db.select({ id: pitchApplications.userId }).from(pitchApplications).where(and(eq(pitchApplications.competitionEventId, refId), eq(pitchApplications.status, "accepted")));
    return rows.map((r) => r.id);
  }
  if (kind === "support") {
    const rows = await db.select({ id: supportRequests.userId }).from(supportRequests).where(eq(supportRequests.id, refId));
    return rows.map((r) => r.id);
  }
  if (kind === "class") {
    const rows = await db.select({ id: enrollments.userId }).from(enrollments).where(and(eq(enrollments.classId, refId), eq(enrollments.status, "enrolled")));
    return rows.map((r) => r.id);
  }
  return [];
}

/** Every pitch competition, support request and class this member can book calls for. */
async function contextsOf(userId: number): Promise<Set<string>> {
  const [review, pitch, support, cls] = await Promise.all([
    db.select({ id: pitchApplications.competitionEventId }).from(pitchApplications).where(and(eq(pitchApplications.userId, userId), inArray(pitchApplications.status, REVIEWABLE))),
    db.select({ id: pitchApplications.competitionEventId }).from(pitchApplications).where(and(eq(pitchApplications.userId, userId), eq(pitchApplications.status, "accepted"))),
    db.select({ id: supportRequests.id }).from(supportRequests).where(eq(supportRequests.userId, userId)),
    db.select({ id: enrollments.classId }).from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.status, "enrolled"))),
  ]);
  return new Set([...review.map((r) => key("review", r.id)), ...pitch.map((r) => key("pitch", r.id)), ...support.map((r) => key("support", r.id)), ...cls.map((r) => key("class", r.id))]);
}

/** Names for the things calls are attached to. */
export async function contextLabels(pairs: { kind: string; refId: number }[]): Promise<Map<string, string>> {
  const ids = (kind: string) => [...new Set(pairs.filter((p) => p.kind === kind).map((p) => p.refId))];
  const [p, s, c] = [[...new Set([...ids("pitch"), ...ids("review")])], ids("support"), ids("class")];
  const [events, requests, courses] = await Promise.all([
    p.length ? db.select({ id: pitchCompetitionEvents.id, name: pitchCompetitionEvents.name }).from(pitchCompetitionEvents).where(inArray(pitchCompetitionEvents.id, p)) : [],
    s.length ? db.select({ id: supportRequests.id, subject: supportRequests.subject }).from(supportRequests).where(inArray(supportRequests.id, s)) : [],
    c.length ? db.select({ id: classes.id, title: classes.title }).from(classes).where(inArray(classes.id, c)) : [],
  ]);
  return new Map([
    ...events.flatMap((e) => [[key("pitch", e.id), eventTitle(e.name)] as const, [key("review", e.id), eventTitle(e.name)] as const]),
    ...requests.map((r) => [key("support", r.id), r.subject] as const),
    ...courses.map((x) => [key("class", x.id), x.title] as const),
  ]);
}

async function views(slots: (typeof callSlots.$inferSelect)[], viewerId: number | null, forTeam: boolean): Promise<CallView[]> {
  if (!slots.length) return [];
  const slotIds = slots.map((s) => s.id);
  const hostIds = [...new Set(slots.flatMap(withIds))];
  const [bookings, hosts, labels] = await Promise.all([
    db.select({ id: callBookings.id, slotId: callBookings.slotId, userId: callBookings.userId, name: users.name, email: users.email, business: users.businessName })
      .from(callBookings).innerJoin(users, eq(users.id, callBookings.userId))
      .where(and(inArray(callBookings.slotId, slotIds), isNull(callBookings.cancelledAt))),
    hostIds.length ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, hostIds)) : [],
    contextLabels(slots.map((s) => ({ kind: s.kind, refId: s.refId }))),
  ]);
  const now = Date.now();
  return slots.map((s) => {
    const mine = bookings.filter((b) => b.slotId === s.id);
    const myBooking = viewerId ? mine.find((b) => b.userId === viewerId) : undefined;
    const showWhere = forTeam || s.isGroup || Boolean(myBooking);
    return {
      slotId: s.id, kind: s.kind, refId: s.refId, kindLabel: CALL_KIND_LABEL[s.kind] ?? "Call",
      context: labels.get(key(s.kind, s.refId)) ?? "", when: dateTime(s.startsAt), startsAt: s.startsAt.toISOString(), durationMin: s.durationMin,
      where: showWhere ? s.videoJoinUrl ?? s.location : null,
      hostName: nameList(withIds(s).map((id) => hosts.find((h) => h.id === id)?.name).filter((n): n is string => Boolean(n))) || null, note: s.note, isGroup: s.isGroup,
      isPast: s.startsAt.getTime() + s.durationMin * 60_000 < now,
      taken: !s.isGroup && mine.length > 0, myBookingId: myBooking?.id ?? null,
      booked: forTeam ? mine.map((b) => ({ name: b.name, email: b.email, business: b.business })) : [],
    };
  });
}

const upcoming = () => and(isNull(callSlots.cancelledAt), gt(callSlots.startsAt, new Date(Date.now() - 2 * 3_600_000)));

/** Upcoming calls this member can see: ones they booked, group calls, and open times. Optionally for one place only. */
export function memberCalls(userId: number, only?: { kind: CallKind; refId?: number }): Promise<CallView[]> {
  return soft("your calls", async () => {
    const [mine, slots] = await Promise.all([contextsOf(userId), db.select().from(callSlots).where(upcoming()).orderBy(asc(callSlots.startsAt))]);
    const visible = slots.filter((s) => mine.has(key(s.kind, s.refId)) && (!only || (s.kind === only.kind && (only.refId == null || s.refId === only.refId))));
    const all = await views(visible, userId, false);
    // Someone else's one-person call is none of this member's business.
    return all.filter((c) => !c.isPast && (c.isGroup || c.myBookingId || !c.taken));
  }, []);
}

/** When each applicant's application review meeting is (or was), by user id. For the team's application list. */
export function reviewMeetingsFor(eventId: number): Promise<Map<number, string>> {
  return soft("review meetings", async () => {
    const rows = await db.select({ userId: callBookings.userId, startsAt: callSlots.startsAt })
      .from(callBookings).innerJoin(callSlots, eq(callSlots.id, callBookings.slotId))
      .where(and(eq(callSlots.kind, "review"), eq(callSlots.refId, eventId), isNull(callSlots.cancelledAt), isNull(callBookings.cancelledAt)))
      .orderBy(asc(callSlots.startsAt));
    // The latest booking wins if someone has had more than one.
    return new Map(rows.map((r) => [r.userId, dateTime(r.startsAt)]));
  }, new Map());
}

/** Every upcoming time, for the team. */
export function teamCalls(): Promise<CallView[]> {
  return soft("calls", async () => views(await db.select().from(callSlots).where(upcoming()).orderBy(asc(callSlots.startsAt)), null, true), []);
}

/** What the team can open call times for. */
export function callContexts(): Promise<{ value: string; label: string; group: string }[]> {
  return soft("what calls can be for", async () => {
    const [events, requests, courses] = await Promise.all([
      db.select({ id: pitchCompetitionEvents.id, name: pitchCompetitionEvents.name, startDate: pitchCompetitionEvents.startDate }).from(pitchCompetitionEvents),
      db.select({ id: supportRequests.id, subject: supportRequests.subject, member: users.name }).from(supportRequests).innerJoin(users, eq(users.id, supportRequests.userId))
        .where(inArray(supportRequests.status, ["open", "in_progress"])),
      db.select({ id: classes.id, title: classes.title }).from(classes).where(eq(classes.isPublished, true)).orderBy(asc(classes.title)),
    ]);
    const soon = Date.now() - 86_400_000;
    const open = events.filter((e) => !e.startDate || e.startDate.getTime() > soon);
    return [
      ...open.map((e) => ({ value: key("review", e.id), label: eventTitle(e.name), group: "Application review meetings (everyone who applied, 15 minutes)" })),
      ...events.filter((e) => !e.startDate || e.startDate.getTime() > soon).map((e) => ({ value: key("pitch", e.id), label: eventTitle(e.name), group: "Pitch prep calls (people chosen to pitch)" })),
      ...requests.map((r) => ({ value: key("support", r.id), label: `${r.member}: ${r.subject}`, group: "Open support requests" })),
      ...courses.map((c) => ({ value: key("class", c.id), label: c.title, group: "Classes" })),
    ];
  }, []);
}
