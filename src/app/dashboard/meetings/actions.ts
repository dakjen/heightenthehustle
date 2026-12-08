"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { meetings, users } from "@/db/schema";
import { getSession } from "@/lib/session";
import { isStaff, requireStaff } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { MEETING_LENGTHS } from "@/lib/meetings";
import { notifyUser } from "@/lib/notifications";
import { appUrl, esc, notifyApprovers, notifyHtml } from "@/lib/notify";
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
  revalidatePath("/dashboard/meetings");
  revalidatePath("/dashboard/admin/meetings");
  revalidatePath("/dashboard", "layout");
};
const NOT_READY = "If this is the first time using this page, the database update may not have been run yet.";

/** A member asks the team for a meeting. The team picks the time. */
export async function requestMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const topic = text(fd, "topic", 140);
  const details = text(fd, "details");
  const preferredTimes = text(fd, "preferredTimes", 500);
  const fieldErrors: Record<string, string> = {};
  if (!topic) fieldErrors.topic = "Tell us what the meeting is about.";
  if (!preferredTimes) fieldErrors.preferredTimes = "Tell us when you're free.";
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  try {
    await db.insert(meetings).values({ memberId: me.id, topic, details: details || null, preferredTimes, createdById: me.id });
    const link = { href: `${appUrl()}/dashboard/admin/meetings`, label: "Schedule it" };
    await notifyApprovers(
      `Meeting request: ${me.name}`,
      `${me.name} asked for a meeting.\n\nAbout: ${topic}\nWhen they're free: ${preferredTimes}${details ? `\n\n${details}` : ""}\n\nSchedule it: ${link.href}`,
      notifyHtml("New meeting request", `<p><strong>${esc(me.name)}</strong> asked for a meeting.</p><p><strong>About:</strong> ${esc(topic)}<br/><strong>When they're free:</strong> ${esc(preferredTimes)}</p>${details ? `<p>${esc(details)}</p>` : ""}`, link),
    );
    refresh();
    return { message: "Request sent. Our team will pick a time and you'll get an email and a notification here.", error: "" };
  } catch (error) {
    console.error("requestMeeting failed:", error);
    return { message: "", error: "We couldn't send your request just now. Please try again." };
  }
}

/** The team sets (or changes) the time: for a member's request, or a new meeting with a member they pick. */
export async function scheduleMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireStaff();
  const meetingId = idOf(fd, "meetingId");
  const memberId = idOf(fd, "memberId");
  const topic = text(fd, "topic", 140);
  const location = text(fd, "location", 500);
  const startsAt = easternToDate(text(fd, "date", 10), text(fd, "time", 5));
  const duration = Number(fd.get("durationMin"));
  const durationMin = (MEETING_LENGTHS as readonly number[]).includes(duration) ? duration : 30;
  const teamNote = text(fd, "teamNote");
  const fieldErrors: Record<string, string> = {};
  if (!meetingId && !memberId) fieldErrors.memberId = "Choose a member.";
  if (!meetingId && !topic) fieldErrors.topic = "Say what the meeting is about.";
  if (!startsAt || !text(fd, "time", 5)) fieldErrors.date = "Choose a date and a time.";
  else if (startsAt.getTime() < Date.now()) fieldErrors.date = "That time has already passed.";
  if (!location) fieldErrors.location = "Add a video link, phone number or address.";
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  try {
    let id = meetingId;
    let wasScheduled = false;
    if (meetingId) {
      const [existing] = await db.select().from(meetings).where(eq(meetings.id, meetingId));
      if (!existing) return { message: "", error: "Meeting not found." };
      wasScheduled = existing.status === "scheduled";
      await db.update(meetings).set({ startsAt, durationMin, location, status: "scheduled", hostId: me.id, teamNote: teamNote || null, updatedAt: new Date() }).where(eq(meetings.id, meetingId));
    } else {
      const [member] = await db.select({ id: users.id, status: users.status }).from(users).where(eq(users.id, memberId));
      if (!member || member.status !== "approved") return { message: "", error: "Choose a member.", fieldErrors: { memberId: "Choose a member." } };
      const [made] = await db.insert(meetings).values({ memberId, hostId: me.id, topic, details: text(fd, "details") || null, startsAt, durationMin, location, status: "scheduled", teamNote: teamNote || null, createdById: me.id }).returning({ id: meetings.id });
      id = made.id;
    }

    const [meeting] = await db.select().from(meetings).where(eq(meetings.id, id));
    const [member] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, meeting.memberId));
    const when = dateTime(startsAt);
    const title = `${wasScheduled ? "Meeting moved" : "Meeting scheduled"}: ${meeting.topic}`;
    const body = `${when} (${durationMin} minutes)\nWith ${me.name}\nWhere: ${location}`;
    await notifyUser(meeting.memberId, { title, body, href: "/dashboard/meetings" });
    const link = { href: `${appUrl()}/dashboard/meetings`, label: "See your meetings" };
    const result = await sendEmail({
      to: { email: member.email, name: member.name },
      subject: title,
      text: `Hi ${member.name},\n\n${wasScheduled ? "Your meeting has a new time." : "Your meeting with the Heighten The Hustle team is scheduled."}\n\n${meeting.topic}\n${body}\n\nCan't make it? Cancel in the portal or message our team.\n\n${link.href}\n\nThe Heighten The Hustle team`,
      html: notifyHtml(esc(title), `<p>Hi ${esc(member.name)},</p><p>${wasScheduled ? "Your meeting has a new time." : "Your meeting with the Heighten The Hustle team is scheduled."}</p><p><strong>When:</strong> ${esc(when)} (${durationMin} minutes)<br/><strong>With:</strong> ${esc(me.name)}<br/><strong>Where:</strong> ${esc(location)}</p><p>Can't make it? Cancel in the portal or message our team.</p>`, link),
    });
    refresh();
    return { message: `Scheduled for ${when}. ${result.sent ? `${member.name} was emailed.` : `The email to ${member.name} could not be sent, so tell them yourself.`}`, error: "" };
  } catch (error) {
    console.error("scheduleMeeting failed:", error);
    return { message: "", error: `Could not schedule the meeting. ${NOT_READY}` };
  }
}

/** Cancel a meeting or a request. The member can cancel their own; the team can cancel any. The other side is told. */
export async function cancelMeeting(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const id = idOf(fd, "meetingId");
  try {
    const [meeting] = id ? await db.select().from(meetings).where(eq(meetings.id, id)) : [];
    const staff = isStaff(me);
    if (!meeting || (!staff && meeting.memberId !== me.id)) return { message: "", error: "Meeting not found." };
    if (meeting.status === "cancelled") return { message: "Already cancelled.", error: "" };
    await db.update(meetings).set({ status: "cancelled", updatedAt: new Date() }).where(eq(meetings.id, id));

    const when = meeting.startsAt ? dateTime(meeting.startsAt) : "";
    const title = `Meeting cancelled: ${meeting.topic}`;
    if (meeting.memberId === me.id) {
      // The member backed out: tell the team.
      const link = `${appUrl()}/dashboard/admin/meetings`;
      await notifyApprovers(title, `${me.name} cancelled ${when ? `the meeting on ${when}` : "their meeting request"}.\n\n${link}`, notifyHtml("Meeting cancelled", `<p><strong>${esc(me.name)}</strong> cancelled ${when ? `the meeting on ${esc(when)}` : "their meeting request"}.</p><p>${esc(meeting.topic)}</p>`, { href: link, label: "See meetings" }));
    } else {
      // The team cancelled: tell the member.
      const [member] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, meeting.memberId));
      await notifyUser(meeting.memberId, { title, body: when ? `Was set for ${when}. Message our team to find a new time.` : "Message our team if you still want to meet.", href: "/dashboard/meetings" });
      if (member && meeting.status === "scheduled") {
        await sendEmail({
          to: { email: member.email, name: member.name },
          subject: title,
          text: `Hi ${member.name},\n\nYour meeting on ${when} has been cancelled. Message our team in the portal to find a new time.\n\n${appUrl()}/dashboard/meetings\n\nThe Heighten The Hustle team`,
          html: notifyHtml("Meeting cancelled", `<p>Hi ${esc(member.name)},</p><p>Your meeting on <strong>${esc(when)}</strong> has been cancelled. Message our team in the portal to find a new time.</p>`, { href: `${appUrl()}/dashboard/meetings`, label: "See your meetings" }),
        });
      }
    }
    refresh();
    return { message: "Cancelled.", error: "" };
  } catch (error) {
    console.error("cancelMeeting failed:", error);
    return { message: "", error: "Could not cancel it. Please try again." };
  }
}
