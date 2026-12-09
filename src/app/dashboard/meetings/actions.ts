"use server";

import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { callBookings, callSlots, users } from "@/db/schema";
import { getSession } from "@/lib/session";
import { isStaff, requireStaff } from "@/lib/auth";
import { addCalendarEvent, cancelVideoMeeting, createVideoMeeting, removeCalendarEvent } from "@/lib/call-integrations";
import { CALL_KINDS, CALL_KIND_LABEL, CALL_LENGTHS, REVIEW_MINUTES, contextLabels, eligibleUserIds, nameList, teamMembers, withIds } from "@/lib/calls";
import { sendEmail } from "@/lib/email";
import { notifyUser } from "@/lib/notifications";
import { appUrl, esc, notifyHtml } from "@/lib/notify";
import { dateTime, easternToDate } from "@/lib/pitch";
import { FormState } from "@/types/form-state";

const text = (fd: FormData, name: string, max = 2000) => {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
const idOf = (fd: FormData, name: string) => {
  const n = Number(fd.get(name));
  return Number.isInteger(n) && n > 0 ? n : 0;
};
const refresh = () => {
  revalidatePath("/dashboard", "layout");
};
const NOT_READY = "If this is the first time using this page, the database update may not have been run yet.";
const CALLS_PATH = "/dashboard/meetings";
const MAX_TIMES = 40;

async function labelFor(kind: string, refId: number): Promise<string> {
  return (await contextLabels([{ kind, refId }])).get(`${kind}:${refId}`) ?? "";
}
const people = (ids: number[]) => (ids.length ? db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, ids)) : Promise.resolve([]));

/** The team opens call times: one group call, or a run of one-person times members can book. */
export async function openCallTimes(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireStaff();
  const [kind, refRaw] = text(fd, "context", 40).split(":");
  const refId = Number(refRaw);
  const date = text(fd, "date", 10);
  const from = text(fd, "from", 5);
  const to = text(fd, "to", 5);
  const length = Number(fd.get("durationMin"));
  const durationMin = (CALL_LENGTHS as readonly number[]).includes(length) ? length : kind === "review" ? REVIEW_MINUTES : 30;
  const isGroup = fd.get("who") === "group" && kind !== "support";
  const location = text(fd, "location", 500);
  const note = text(fd, "note", 1000);

  // Who on the team the call is with. Whoever opens the times is on it unless they choose otherwise.
  const team = await teamMembers();
  const picked = [...new Set(fd.getAll("with").map(Number))].filter((id) => team.some((t) => t.id === id));
  const withUserIds = picked.length ? picked : [me.id];
  const withNames = nameList(withUserIds.map((id) => team.find((t) => t.id === id)?.name ?? me.name));

  const fieldErrors: Record<string, string> = {};
  const label = (CALL_KINDS as readonly string[]).includes(kind) && Number.isInteger(refId) && refId > 0 ? await labelFor(kind, refId).catch(() => "") : "";
  if (!label) fieldErrors.context = "Choose what the call is for.";
  const first = easternToDate(date, from);
  const last = to ? easternToDate(date, to) : null;
  if (!first || !from) fieldErrors.date = "Choose a date and a start time.";
  else if (first.getTime() < Date.now()) fieldErrors.date = "That time has already passed.";
  else if (to && (!last || last.getTime() < first.getTime() + durationMin * 60_000)) fieldErrors.to = "The end time is too early to fit one call.";
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  // One time, or back-to-back times until the end time.
  const starts: Date[] = [];
  if (!isGroup && last) {
    for (let t = first!.getTime(); t + durationMin * 60_000 <= last.getTime() && starts.length < MAX_TIMES; t += durationMin * 60_000) starts.push(new Date(t));
  } else {
    starts.push(first!);
  }

  try {
    const made = await db.insert(callSlots).values(starts.map((startsAt) => ({ kind, refId, hostId: withUserIds[0], withUserIds, startsAt, durationMin, isGroup, location: location || null, note: note || null, createdById: me.id }))).returning();
    const title = `${CALL_KIND_LABEL[kind]}: ${label}`;
    for (const slot of made) {
      // Zoom and Google Calendar plug in here. Both do nothing until they are connected.
      const video = location ? null : await createVideoMeeting(slot, title);
      const calendarEventId = isGroup ? await addCalendarEvent(slot, title, null) : null;
      if (video || calendarEventId) {
        await db.update(callSlots).set({
          ...(video ? { videoProvider: video.provider, videoMeetingId: video.meetingId, videoJoinUrl: video.joinUrl } : {}),
          ...(calendarEventId ? { calendarProvider: "google", calendarEventId } : {}),
        }).where(eq(callSlots.id, slot.id));
      }
    }

    const ids = await eligibleUserIds(kind, refId);
    const when = dateTime(starts[0]);
    const headline = isGroup ? `Call scheduled: ${label}` : `Pick a time for your call: ${label}`;
    const body = isGroup ? `${when} (${durationMin} minutes)\nWith ${withNames}${location ? `\nWhere: ${location}` : ""}${note ? `\n${note}` : ""}` : `${CALL_KIND_LABEL[kind]} with ${withNames}. ${made.length} time${made.length === 1 ? "" : "s"} open${note ? `\n${note}` : ""}`;
    await notifyUser(ids, { title: headline, body, href: CALLS_PATH });
    let emailed = 0;
    if (fd.get("tell") === "on") {
      const link = { href: `${appUrl()}${CALLS_PATH}`, label: isGroup ? "See the call" : "Pick a time" };
      for (const p of await people(ids)) {
        const result = await sendEmail({
          to: { email: p.email, name: p.name },
          subject: headline,
          text: `Hi ${p.name},\n\n${isGroup ? `The Heighten The Hustle team scheduled a call.\n\n${label}\n${body}` : `The Heighten The Hustle team opened times for a ${CALL_KIND_LABEL[kind].toLowerCase()} (${label}). Pick the one that works for you. Times go to whoever books first.`}\n\n${link.href}\n\nThe Heighten The Hustle team`,
          html: notifyHtml(esc(headline), `<p>Hi ${esc(p.name)},</p>${isGroup ? `<p>The Heighten The Hustle team scheduled a call.</p><p style="white-space:pre-wrap"><strong>${esc(label)}</strong>\n${esc(body)}</p>` : `<p>The Heighten The Hustle team opened times for a ${esc(CALL_KIND_LABEL[kind].toLowerCase())} (<strong>${esc(label)}</strong>). Pick the one that works for you. Times go to whoever books first.</p>`}`, link),
        });
        if (result.sent) emailed++;
      }
    }
    refresh();
    const who = ids.length === 0 ? " Nobody can see it yet: there is no one chosen, enrolled or attached to it." : fd.get("tell") === "on" ? ` ${emailed} of ${ids.length} emailed.` : ` ${ids.length} notified in the portal, no email sent.`;
    return { message: `${made.length} time${made.length === 1 ? "" : "s"} opened.${who}`, error: "" };
  } catch (error) {
    console.error("openCallTimes failed:", error);
    return { message: "", error: `Could not open the times. ${NOT_READY}` };
  }
}

/** A member takes an open time. First to book gets it. One upcoming call per pitch competition, support request or class. */
export async function bookCall(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const slotId = idOf(fd, "slotId");
  try {
    const [slot] = slotId ? await db.select().from(callSlots).where(eq(callSlots.id, slotId)) : [];
    if (!slot || slot.cancelledAt || slot.isGroup || slot.startsAt.getTime() < Date.now()) return { message: "", error: "That time is no longer open." };
    if (!(await eligibleUserIds(slot.kind, slot.refId)).includes(me.id)) return { message: "", error: "That time is no longer open." };

    const active = and(isNull(callBookings.cancelledAt), isNull(callSlots.cancelledAt));
    const mine = await db.select({ id: callBookings.id }).from(callBookings).innerJoin(callSlots, eq(callSlots.id, callBookings.slotId))
      .where(and(active, eq(callBookings.userId, me.id), eq(callSlots.kind, slot.kind), eq(callSlots.refId, slot.refId), gt(callSlots.startsAt, new Date())));
    if (mine.length) return { message: "", error: "You already have a call booked for this. Cancel it first to pick another time." };

    const [booking] = await db.insert(callBookings).values({ slotId, userId: me.id }).returning();
    // Two people can press Book at the same moment. The earlier booking keeps the time.
    const [winner] = await db.select({ id: callBookings.id }).from(callBookings).where(and(eq(callBookings.slotId, slotId), isNull(callBookings.cancelledAt))).orderBy(asc(callBookings.id)).limit(1);
    if (winner?.id !== booking.id) {
      await db.delete(callBookings).where(eq(callBookings.id, booking.id));
      refresh();
      return { message: "", error: "Someone booked that time a moment ago. Pick another." };
    }

    const label = await labelFor(slot.kind, slot.refId);
    const title = `${CALL_KIND_LABEL[slot.kind]}: ${label}`;
    const calendarEventId = await addCalendarEvent(slot, title, { name: me.name, email: me.email });
    if (calendarEventId) await db.update(callBookings).set({ calendarEventId }).where(eq(callBookings.id, booking.id));

    const when = dateTime(slot.startsAt);
    const where = slot.videoJoinUrl ?? slot.location;
    const hosts = await people(withIds(slot));
    const withWhom = hosts.length ? `\nWith ${nameList(hosts.map((h) => h.name))}` : "";
    const facts = `${when} (${slot.durationMin} minutes)${withWhom}${where ? `\nWhere: ${where}` : "\nWe'll send you the link or number before the call."}`;
    await notifyUser(me.id, { title: `Call booked: ${label}`, body: facts, href: CALLS_PATH });
    await sendEmail({
      to: { email: me.email, name: me.name },
      subject: `Call booked: ${label}`,
      text: `Hi ${me.name},\n\nYour ${CALL_KIND_LABEL[slot.kind].toLowerCase()} is booked.\n\n${facts}\n\nCan't make it? Cancel in the portal so someone else can take the time.\n\n${appUrl()}${CALLS_PATH}\n\nThe Heighten The Hustle team`,
      html: notifyHtml("Your call is booked", `<p>Hi ${esc(me.name)},</p><p>Your ${esc(CALL_KIND_LABEL[slot.kind].toLowerCase())} for <strong>${esc(label)}</strong> is booked.</p><p style="white-space:pre-wrap">${esc(facts)}</p><p>Can't make it? Cancel in the portal so someone else can take the time.</p>`, { href: `${appUrl()}${CALLS_PATH}`, label: "See your calls" }),
    });
    // Everyone on the team who is on this call is told.
    await notifyUser(hosts.map((h) => h.id), { title: `${me.name} booked a call: ${label}`, body: when, href: "/dashboard/admin/meetings" });
    for (const host of hosts) {
      await sendEmail({
        to: { email: host.email, name: host.name },
        subject: `${me.name} booked a call: ${when}`,
        text: `${me.name} booked a ${CALL_KIND_LABEL[slot.kind].toLowerCase()} with ${hosts.length > 1 ? nameList(hosts.map((h) => h.name)) : "you"}.\n\n${label}\n${when} (${slot.durationMin} minutes)\n\n${appUrl()}/dashboard/admin/meetings`,
        html: notifyHtml(`${esc(me.name)} booked a call`, `<p><strong>${esc(me.name)}</strong> booked a ${esc(CALL_KIND_LABEL[slot.kind].toLowerCase())} with ${hosts.length > 1 ? esc(nameList(hosts.map((h) => h.name))) : "you"}.</p><p><strong>${esc(label)}</strong><br/>${esc(when)} (${slot.durationMin} minutes)</p>`, { href: `${appUrl()}/dashboard/admin/meetings`, label: "See calls" }),
      });
    }
    refresh();
    return { message: `Booked for ${when}.`, error: "" };
  } catch (error) {
    console.error("bookCall failed:", error);
    return { message: "", error: "We couldn't book that just now. Please try again." };
  }
}

/** A member gives their time back. It opens up again for others, and the host is told. */
export async function cancelBooking(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const id = idOf(fd, "bookingId");
  try {
    const [booking] = id ? await db.select().from(callBookings).where(eq(callBookings.id, id)) : [];
    if (!booking || booking.userId !== me.id || booking.cancelledAt) return { message: "", error: "Booking not found." };
    const [slot] = await db.select().from(callSlots).where(eq(callSlots.id, booking.slotId));
    await db.update(callBookings).set({ cancelledAt: new Date() }).where(eq(callBookings.id, id));
    await removeCalendarEvent(booking.calendarEventId);
    if (slot) {
      await notifyUser(withIds(slot), { title: `${me.name} cancelled their call`, body: `${dateTime(slot.startsAt)}. The time is open again.`, href: "/dashboard/admin/meetings" });
    }
    refresh();
    return { message: "Cancelled. You can pick another time.", error: "" };
  } catch (error) {
    console.error("cancelBooking failed:", error);
    return { message: "", error: "Could not cancel it. Please try again." };
  }
}

/** The team takes a time down. Anyone who had it booked is emailed. */
export async function removeCallTime(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return { message: "", error: "Please sign in again." };
  const id = idOf(fd, "slotId");
  try {
    const [slot] = id ? await db.select().from(callSlots).where(eq(callSlots.id, id)) : [];
    if (!slot || slot.cancelledAt) return { message: "", error: "Time not found." };
    await db.update(callSlots).set({ cancelledAt: new Date() }).where(eq(callSlots.id, id));
    await cancelVideoMeeting(slot);
    await removeCalendarEvent(slot.calendarEventId);

    const bookings = await db.select().from(callBookings).where(and(eq(callBookings.slotId, id), isNull(callBookings.cancelledAt)));
    for (const b of bookings) await removeCalendarEvent(b.calendarEventId);
    const label = await labelFor(slot.kind, slot.refId);
    const when = dateTime(slot.startsAt);
    const told = slot.isGroup ? await eligibleUserIds(slot.kind, slot.refId) : bookings.map((b) => b.userId);
    await notifyUser(told, { title: `Call cancelled: ${label}`, body: `Was set for ${when}.`, href: CALLS_PATH });
    if (!slot.isGroup) {
      for (const p of await people(told)) {
        await sendEmail({
          to: { email: p.email, name: p.name },
          subject: `Call cancelled: ${label}`,
          text: `Hi ${p.name},\n\nYour call on ${when} has been cancelled. Check the portal for other open times, or message our team.\n\n${appUrl()}${CALLS_PATH}\n\nThe Heighten The Hustle team`,
          html: notifyHtml("Call cancelled", `<p>Hi ${esc(p.name)},</p><p>Your call on <strong>${esc(when)}</strong> has been cancelled. Check the portal for other open times, or message our team.</p>`, { href: `${appUrl()}${CALLS_PATH}`, label: "See open times" }),
        });
      }
    }
    refresh();
    return { message: bookings.length ? "Removed. The person who booked it was emailed." : "Removed.", error: "" };
  } catch (error) {
    console.error("removeCallTime failed:", error);
    return { message: "", error: "Could not remove it." };
  }
}

/** The team adds or changes the link, number or address for a time. Whoever is on that call is told. */
export async function setCallWhere(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return { message: "", error: "Please sign in again." };
  const id = idOf(fd, "slotId");
  const location = text(fd, "location", 500);
  if (!location) return { message: "", error: "Add a video link, phone number or address." };
  try {
    const [slot] = id ? await db.select().from(callSlots).where(eq(callSlots.id, id)) : [];
    if (!slot || slot.cancelledAt) return { message: "", error: "Time not found." };
    await db.update(callSlots).set({ location }).where(eq(callSlots.id, id));

    const bookings = await db.select({ userId: callBookings.userId }).from(callBookings).where(and(eq(callBookings.slotId, id), isNull(callBookings.cancelledAt)));
    const told = slot.isGroup ? await eligibleUserIds(slot.kind, slot.refId) : bookings.map((b) => b.userId);
    const label = await labelFor(slot.kind, slot.refId);
    const when = dateTime(slot.startsAt);
    await notifyUser(told, { title: `Where to join your call: ${label}`, body: `${when}\nWhere: ${location}`, href: CALLS_PATH });
    let emailed = 0;
    for (const p of await people(told)) {
      const result = await sendEmail({
        to: { email: p.email, name: p.name },
        subject: `Where to join your call: ${label}`,
        text: `Hi ${p.name},\n\nHere is where to join your ${CALL_KIND_LABEL[slot.kind].toLowerCase()} on ${when}:\n\n${location}\n\n${appUrl()}${CALLS_PATH}\n\nThe Heighten The Hustle team`,
        html: notifyHtml("Where to join your call", `<p>Hi ${esc(p.name)},</p><p>Here is where to join your ${esc(CALL_KIND_LABEL[slot.kind].toLowerCase())} (<strong>${esc(label)}</strong>) on <strong>${esc(when)}</strong>:</p><p>${esc(location)}</p>`, { href: `${appUrl()}${CALLS_PATH}`, label: "See your calls" }),
      });
      if (result.sent) emailed++;
    }
    refresh();
    return { message: told.length ? `Saved. ${emailed} of ${told.length} emailed, all notified in the portal.` : "Saved.", error: "" };
  } catch (error) {
    console.error("setCallWhere failed:", error);
    return { message: "", error: "Could not save it." };
  }
}
