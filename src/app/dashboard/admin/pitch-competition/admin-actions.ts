"use server";

import { notifyUser } from "@/lib/notifications";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { del } from "@vercel/blob";
import { publicBlobToken } from "@/lib/blob-tokens";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  pitchApplications, pitchCompetitionEvents, pitchEventSettings, pitchPhotos, pitchQuestions,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { appUrl, esc, notifyHtml } from "@/lib/notify";
import { dateTime, easternToDate, eventDate, eventTitle, isQuestionType } from "@/lib/pitch";
import { settingsFor } from "@/lib/pitch-data";
import { FormState } from "@/types/form-state";

const text = (fd: FormData, name: string) => {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const idOf = (fd: FormData, name: string) => {
  const n = Number(fd.get(name));
  return Number.isInteger(n) && n > 0 ? n : 0;
};
const refresh = (eventId: number) => {
  revalidatePath("/dashboard/admin/pitch-competition");
  revalidatePath(`/dashboard/admin/pitch-competition/${eventId}`);
  revalidatePath("/dashboard/pitch-competition");
  revalidatePath(`/dashboard/pitch-competition/${eventId}`);
  revalidatePath("/dashboard");
};

async function upsertSettings(eventId: number, values: Partial<typeof pitchEventSettings.$inferInsert>) {
  await db.insert(pitchEventSettings)
    .values({ competitionEventId: eventId, ...values })
    .onConflictDoUpdate({ target: pitchEventSettings.competitionEventId, set: { ...values, updatedAt: new Date() } });
}

/** Save everything on the Settings tab. */
export async function saveEventSettings(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const eventId = idOf(fd, "eventId");
  if (!eventId) return { message: "", error: "Competition not found." };

  const name = text(fd, "name");
  const date = text(fd, "date");
  const openDate = text(fd, "openDate");
  const closeDate = text(fd, "closeDate");
  const deckDate = text(fd, "deckDate");
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = "Give the competition a name.";

  // Event day is stored at noon Eastern so the day never slips in another time zone.
  const startDate = date ? easternToDate(date, "12:00") : null;
  if (date && !startDate) fieldErrors.date = "That date isn't valid.";
  const opensAt = openDate ? easternToDate(openDate, text(fd, "openTime") || "09:00") : null;
  if (openDate && !opensAt) fieldErrors.openDate = "That date isn't valid.";
  const closesAt = closeDate ? easternToDate(closeDate, text(fd, "closeTime") || "23:59") : null;
  if (closeDate && !closesAt) fieldErrors.closeDate = "That date isn't valid.";
  if (opensAt && closesAt && closesAt <= opensAt) fieldErrors.closeDate = "The closing date has to be after the opening date.";
  const deckDueAt = deckDate ? easternToDate(deckDate, "23:59") : null;
  if (deckDate && !deckDueAt) fieldErrors.deckDate = "That date isn't valid.";
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  try {
    await db.update(pitchCompetitionEvents)
      .set({ name, description: text(fd, "description") || null, startDate, endDate: startDate })
      .where(eq(pitchCompetitionEvents.id, eventId));
    await upsertSettings(eventId, {
      location: text(fd, "location") || null,
      eventTime: text(fd, "eventTime") || null,
      isPublished: fd.get("isPublished") === "on",
      applicationsOpenAt: opensAt,
      applicationsCloseAt: closesAt,
      applicationIntro: text(fd, "applicationIntro") || null,
      schedule: text(fd, "schedule") || null,
      deckDueAt,
    });
    refresh(eventId);
    return { message: "Saved.", error: "" };
  } catch (error) {
    console.error("saveEventSettings failed:", error);
    return { message: "", error: "Could not save. If this is the first time using this page, the database update may not have been run yet." };
  }
}

/** One-click status changes from the Overview tab. */
export async function setEventState(fd: FormData): Promise<void> {
  await requireAdmin();
  const eventId = idOf(fd, "eventId");
  if (!eventId) return;
  const now = new Date();
  const current = await settingsFor(eventId);
  switch (text(fd, "do")) {
    case "publish":
      await upsertSettings(eventId, { isPublished: true });
      break;
    case "unpublish":
      await upsertSettings(eventId, { isPublished: false });
      break;
    case "open":
      // Opening now also publishes, and clears a closing date that has already passed.
      await upsertSettings(eventId, {
        isPublished: true,
        applicationsOpenAt: now,
        applicationsCloseAt: current?.applicationsCloseAt && current.applicationsCloseAt > now ? current.applicationsCloseAt : null,
      });
      break;
    case "close":
      await upsertSettings(eventId, { applicationsCloseAt: now });
      break;
  }
  refresh(eventId);
}

// ---------- Application questions ----------

export async function addQuestion(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const eventId = idOf(fd, "eventId");
  const label = text(fd, "label");
  const type = text(fd, "type");
  if (!eventId) return { message: "", error: "Competition not found." };
  if (!label) return { message: "", error: "Write the question.", fieldErrors: { label: "Write the question." } };
  if (!isQuestionType(type)) return { message: "", error: "Choose an answer type." };
  const options = type === "choice" ? text(fd, "options").split(/\r?\n/).map((o) => o.trim()).filter(Boolean) : [];
  if (type === "choice" && options.length < 2) return { message: "", error: "Add at least two choices, one per line.", fieldErrors: { options: "Add at least two choices, one per line." } };

  try {
    const [{ next }] = await db.select({ next: sql<number>`coalesce(max(${pitchQuestions.position}), 0) + 1` }).from(pitchQuestions).where(eq(pitchQuestions.competitionEventId, eventId));
    await db.insert(pitchQuestions).values({
      competitionEventId: eventId, position: next, label, help: text(fd, "help") || null, type,
      options: options.length ? options : null, required: fd.get("required") === "on",
    });
    refresh(eventId);
    return { message: `Added: ${label}`, error: "" };
  } catch (error) {
    console.error("addQuestion failed:", error);
    return { message: "", error: "Could not add the question." };
  }
}

export async function changeQuestion(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = idOf(fd, "questionId");
  const q = id ? (await db.select().from(pitchQuestions).where(eq(pitchQuestions.id, id)))[0] : undefined;
  if (!q) return;
  const action = text(fd, "do");
  if (action === "delete") {
    await db.delete(pitchQuestions).where(eq(pitchQuestions.id, id));
  } else if (action === "required") {
    await db.update(pitchQuestions).set({ required: !q.required }).where(eq(pitchQuestions.id, id));
  } else if (action === "up" || action === "down") {
    const all = await db.select().from(pitchQuestions).where(eq(pitchQuestions.competitionEventId, q.competitionEventId)).orderBy(asc(pitchQuestions.position), asc(pitchQuestions.id));
    const i = all.findIndex((x) => x.id === id);
    const j = action === "up" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < all.length) {
      [all[i], all[j]] = [all[j], all[i]];
      await Promise.all(all.map((x, n) => db.update(pitchQuestions).set({ position: n + 1 }).where(eq(pitchQuestions.id, x.id))));
    }
  }
  refresh(q.competitionEventId);
}

// ---------- Reviewing applications ----------

/** Private team notes on one application. Members never see these. */
export async function saveTeamNotes(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = idOf(fd, "applicationId");
  if (!id) return { message: "", error: "Application not found." };
  try {
    const [row] = await db.update(pitchApplications).set({ teamNotes: text(fd, "teamNotes") || null }).where(eq(pitchApplications.id, id)).returning({ eventId: pitchApplications.competitionEventId });
    if (row) revalidatePath(`/dashboard/admin/pitch-competition/${row.eventId}`);
    return { message: "Notes saved.", error: "" };
  } catch (error) {
    console.error("saveTeamNotes failed:", error);
    return { message: "", error: "Could not save the notes." };
  }
}

/**
 * Act on the ticked applications: choose them to pitch (and email them),
 * waitlist, decline, or move back to New. Only "choose" sends an email.
 */
export async function reviewApplications(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const eventId = idOf(fd, "eventId");
  const action = text(fd, "do");
  const ids = fd.getAll("applicationId").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!eventId) return { message: "", error: "Competition not found." };
  if (ids.length === 0) return { message: "", error: "Tick at least one application first." };
  const status = ({ choose: "accepted", waitlist: "waitlisted", decline: "declined", reset: "submitted" } as Record<string, string>)[action];
  if (!status) return { message: "", error: "Choose what to do with them." };

  try {
    const where = and(eq(pitchApplications.competitionEventId, eventId), inArray(pitchApplications.id, ids));
    await db.update(pitchApplications).set({ status, reviewedById: admin.id, updatedAt: new Date() }).where(where);

    let emailed = 0;
    let failed = 0;
    if (action === "choose") {
      const [event] = await db.select().from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, eventId));
      const settings = await settingsFor(eventId);
      const chosen = await db.query.pitchApplications.findMany({ where, with: { user: { columns: { name: true, email: true } } } });
      const title = eventTitle(event.name);
      const link = { href: `${appUrl()}/dashboard/pitch-competition/${eventId}`, label: "Open the competition page" };
      const when = [eventDate(event.startDate), settings?.eventTime, settings?.location].filter(Boolean).join(" · ");
      const deckLine = settings?.deckDueAt ? `Your final pitch deck is due ${dateTime(settings.deckDueAt)}.` : "You will upload your final pitch deck in the portal before the competition.";
      for (const app of chosen) {
        if (app.chosenNotifiedAt) continue; // already told
        await notifyUser(app.userId, { title: `You've been chosen to pitch: ${title}`, body: [when, deckLine].filter(Boolean).join("\n"), href: `/dashboard/pitch-competition/${eventId}` });
        const result = await sendEmail({
          to: { email: app.user.email, name: app.user.name },
          subject: `You've been chosen to pitch: ${title}`,
          text: `Hi ${app.user.name},\n\nCongratulations. ${app.businessName} has been chosen to pitch at the ${title}.\n\n${when}\n\nWhat happens next:\n- We will email you the schedule for the day.\n- ${deckLine}\n- Questions? Message our team in the portal.\n\n${link.href}\n\nThe Heighten The Hustle team`,
          html: notifyHtml("You've been chosen to pitch", `<p>Hi ${esc(app.user.name)},</p><p>Congratulations. <strong>${esc(app.businessName)}</strong> has been chosen to pitch at the <strong>${esc(title)}</strong>.</p><p>${esc(when)}</p><p><strong>What happens next</strong></p><ul><li>We will email you the schedule for the day.</li><li>${esc(deckLine)}</li><li>Questions? Message our team in the portal.</li></ul><p>The Heighten The Hustle team</p>`, link),
        });
        if (result.sent) {
          emailed++;
          await db.update(pitchApplications).set({ chosenNotifiedAt: new Date() }).where(eq(pitchApplications.id, app.id));
        } else {
          failed++;
        }
      }
    }
    refresh(eventId);
    const n = ids.length;
    const what = { choose: "chosen to pitch", waitlist: "waitlisted", decline: "declined", reset: "moved back to New" }[action];
    const mail = action === "choose" ? ` ${emailed} emailed.${failed ? ` ${failed} email(s) could not be sent, so tell them directly.` : ""}` : " No email was sent.";
    return { message: `${n} ${n === 1 ? "application" : "applications"} ${what}.${mail}`, error: "" };
  } catch (error) {
    console.error("reviewApplications failed:", error);
    return { message: "", error: "Could not update the applications." };
  }
}

/** Email the saved schedule to everyone chosen to pitch. */
export async function sendSchedule(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const eventId = idOf(fd, "eventId");
  if (!eventId) return { message: "", error: "Competition not found." };
  const settings = await settingsFor(eventId);
  if (!settings?.schedule?.trim()) return { message: "", error: "Add the schedule on the Settings tab first." };
  try {
    const [event] = await db.select().from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, eventId));
    const chosen = await db.query.pitchApplications.findMany({
      where: and(eq(pitchApplications.competitionEventId, eventId), eq(pitchApplications.status, "accepted")),
      with: { user: { columns: { name: true, email: true } } },
    });
    if (chosen.length === 0) return { message: "", error: "Nobody has been chosen to pitch yet." };
    const title = eventTitle(event.name);
    const link = { href: `${appUrl()}/dashboard/pitch-competition/${eventId}`, label: "Open the competition page" };
    const when = [eventDate(event.startDate), settings.eventTime, settings.location].filter(Boolean).join(" · ");
    let sent = 0;
    await notifyUser(chosen.map((app) => app.userId), { title: `Schedule: ${title}`, body: `${when}\n\n${settings.schedule}`, href: `/dashboard/pitch-competition/${eventId}` });
    for (const app of chosen) {
      const result = await sendEmail({
        to: { email: app.user.email, name: app.user.name },
        subject: `Schedule: ${title}`,
        text: `Hi ${app.user.name},\n\nHere is the schedule for the ${title}.\n\n${when}\n\n${settings.schedule}\n\n${link.href}\n\nThe Heighten The Hustle team`,
        html: notifyHtml(`Schedule: ${esc(title)}`, `<p>Hi ${esc(app.user.name)},</p><p>Here is the schedule for the <strong>${esc(title)}</strong>.</p><p>${esc(when)}</p><div style="white-space:pre-wrap;background:#f6f6f6;border-radius:8px;padding:14px 16px">${esc(settings.schedule)}</div><p>The Heighten The Hustle team</p>`, link),
      });
      if (result.sent) {
        sent++;
        await db.update(pitchApplications).set({ scheduleSentAt: new Date() }).where(eq(pitchApplications.id, app.id));
      }
    }
    refresh(eventId);
    return sent === chosen.length
      ? { message: `Schedule emailed to ${sent} ${sent === 1 ? "person" : "people"}.`, error: "" }
      : { message: "", error: `Schedule emailed to ${sent} of ${chosen.length}. The rest could not be sent.` };
  } catch (error) {
    console.error("sendSchedule failed:", error);
    return { message: "", error: "Could not send the schedule." };
  }
}

export async function removePhoto(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = idOf(fd, "photoId");
  if (!id) return;
  const [photo] = await db.delete(pitchPhotos).where(eq(pitchPhotos.id, id)).returning();
  if (photo) {
    await del(photo.url, { token: publicBlobToken() }).catch((e) => console.warn("Photo blob delete failed:", e));
    refresh(photo.competitionEventId);
  }
}
