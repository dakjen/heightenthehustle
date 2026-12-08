"use server";

import { and, eq } from "drizzle-orm";
import { del, put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  businesses, pitchApplicationFiles, pitchApplications, pitchCompetitionEvents, pitchPhotos, users,
} from "@/db/schema";
import { getSession } from "@/lib/session";
import { privateBlobToken } from "@/lib/blob-tokens";
import { claimUpload, isClaimError, type ClaimedUpload } from "@/lib/direct-uploads";
import { chosenFile } from "@/lib/uploads";
import { appUrl, esc, notifyApprovers, notifyHtml } from "@/lib/notify";
import { eventTitle, photosOpenFor, pitchPhase } from "@/lib/pitch";
import { myApplication, questionsFor, settingsFor, tookPart } from "@/lib/pitch-data";
import { FormState } from "@/types/form-state";

const SMALL_FILE_BYTES = 4 * 1024 * 1024;
type Stored = { pathname: string; fileName: string; contentType: string; size: number };

/**
 * A private file from the form: a verified direct upload when the browser
 * used one, otherwise a small file sent with the form. Null when none chosen.
 */
async function privateFile(fd: FormData, field: string, userId: number): Promise<Stored | { error: string } | null> {
  const claimed: ClaimedUpload | { error: string } | null = await claimUpload(fd, field, "submission", userId);
  if (isClaimError(claimed)) return claimed;
  if (claimed) return claimed;
  const file = chosenFile(fd.get(field));
  if (!file) return null;
  if (file.size > SMALL_FILE_BYTES) return { error: "That file didn't upload. Please try again." };
  const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(-100);
  const blob = await put(`uploads/submission/${userId}/${Date.now()}-${safeName}`, file, { access: "private", addRandomSuffix: true, token: privateBlobToken() });
  return { pathname: blob.pathname, fileName: file.name, contentType: file.type || "application/octet-stream", size: file.size };
}

const refresh = (eventId: number) => {
  revalidatePath("/dashboard/pitch-competition");
  revalidatePath(`/dashboard/pitch-competition/${eventId}`);
  revalidatePath(`/dashboard/admin/pitch-competition/${eventId}`);
  revalidatePath("/dashboard/admin/pitch-competition");
  revalidatePath("/dashboard");
};

/** Send in (or update) an application while applications are open. */
export async function submitApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const eventId = Number(fd.get("eventId"));
  const [event] = Number.isInteger(eventId) ? await db.select().from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, eventId)) : [];
  if (!event) return { message: "", error: "Competition not found." };
  if (pitchPhase(event, await settingsFor(eventId)) !== "open") return { message: "", error: "Applications for this competition are not open." };

  const existing = await myApplication(eventId, me.id);
  if (existing && existing.status !== "submitted") return { message: "", error: "Your application has already been reviewed, so it can't be changed. Message our team if something needs correcting." };

  // Business: one of their profiles when they have any, otherwise the name on their account.
  const mine = await db.select().from(businesses).where(and(eq(businesses.userId, me.id), eq(businesses.isArchived, false)));
  const businessId = Number(fd.get("businessId"));
  let business = mine.find((b) => b.id === businessId) ?? null;
  if (!business && mine.length === 1) business = mine[0];
  const fieldErrors: Record<string, string> = {};
  if (mine.length > 1 && !business) fieldErrors.businessId = "Choose which business is applying.";
  const account = await db.query.users.findFirst({ where: eq(users.id, me.id), columns: { businessName: true } });
  const businessName = business?.businessName ?? account?.businessName ?? me.name;

  const questions = await questionsFor(eventId);
  const answers: Record<string, string> = { ...(existing?.answers ?? {}) };
  const newFiles: { questionId: number; label: string; stored: Stored }[] = [];
  for (const q of questions) {
    const field = `q_${q.id}`;
    if (q.type === "file") {
      const stored = await privateFile(fd, field, me.id);
      if (stored && "error" in stored) fieldErrors[field] = stored.error;
      else if (stored) newFiles.push({ questionId: q.id, label: q.label, stored });
      else if (q.required && !existing?.files.some((f) => f.questionId === q.id)) fieldErrors[field] = "Upload a file.";
      continue;
    }
    const raw = fd.get(field);
    const value = typeof raw === "string" ? raw.trim().slice(0, 5000) : "";
    if (!value) {
      if (q.required) fieldErrors[field] = "This one is required.";
      delete answers[String(q.id)];
      continue;
    }
    if ((q.type === "number" || q.type === "money") && !Number.isFinite(Number(value.replace(/[$,\s]/g, "")))) fieldErrors[field] = "Enter a number.";
    if (q.type === "choice" && !(q.options ?? []).includes(value)) fieldErrors[field] = "Choose one from the list.";
    if (q.type === "yesno" && value !== "Yes" && value !== "No") fieldErrors[field] = "Choose yes or no.";
    answers[String(q.id)] = value;
  }
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted answers.", fieldErrors };

  try {
    let applicationId = existing?.id;
    if (existing) {
      await db.update(pitchApplications).set({ answers, businessId: business?.id ?? null, businessName, updatedAt: new Date() }).where(eq(pitchApplications.id, existing.id));
    } else {
      const [row] = await db.insert(pitchApplications).values({ competitionEventId: eventId, userId: me.id, businessId: business?.id ?? null, businessName, answers }).returning({ id: pitchApplications.id });
      applicationId = row.id;
    }
    for (const f of newFiles) {
      // A new file for a question replaces the earlier one.
      const old = existing?.files.filter((x) => x.questionId === f.questionId) ?? [];
      for (const o of old) {
        await db.delete(pitchApplicationFiles).where(eq(pitchApplicationFiles.id, o.id));
        await del(o.blobPathname, { token: privateBlobToken() }).catch(() => undefined);
      }
      await db.insert(pitchApplicationFiles).values({
        applicationId: applicationId!, questionId: f.questionId, label: f.label,
        fileName: f.stored.fileName, contentType: f.stored.contentType, sizeBytes: f.stored.size, blobPathname: f.stored.pathname,
      });
    }

    if (!existing) {
      const title = eventTitle(event.name);
      const link = { href: `${appUrl()}/dashboard/admin/pitch-competition/${eventId}?tab=applications`, label: "Review applications" };
      await notifyApprovers(
        `New pitch application: ${businessName}`,
        `${me.name} (${businessName}) applied to the ${title}.\n\nReview: ${link.href}`,
        notifyHtml("New pitch application", `<p><strong>${esc(me.name)}</strong> (${esc(businessName)}) applied to the ${esc(title)}.</p>`, link),
      );
    }
    refresh(eventId);
    return { message: existing ? "Your application has been updated." : "Your application is in. We'll be in touch after applications close.", error: "" };
  } catch (error) {
    console.error("submitApplication failed:", error);
    return { message: "", error: "We couldn't save your application just now. Nothing was lost on your side. Please try again." };
  }
}

/** The final pitch deck. One file, and it can't be changed once it's in. */
export async function submitDeck(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const eventId = Number(fd.get("eventId"));
  const application = Number.isInteger(eventId) ? await myApplication(eventId, me.id) : undefined;
  if (!application || application.status !== "accepted") return { message: "", error: "Only people chosen to pitch can submit a deck." };
  if (application.deckSubmittedAt) return { message: "", error: "Your final deck is already submitted and can't be changed." };
  if (fd.get("final") !== "on") return { message: "", error: "Tick the box to confirm this is your final deck.", fieldErrors: { final: "Please confirm." } };

  try {
    const stored = await privateFile(fd, "deck", me.id);
    if (!stored) return { message: "", error: "Choose your pitch deck file.", fieldErrors: { deck: "Choose a file." } };
    if ("error" in stored) return { message: "", error: stored.error, fieldErrors: { deck: stored.error } };
    await db.update(pitchApplications).set({
      deckFileName: stored.fileName, deckContentType: stored.contentType, deckSizeBytes: stored.size,
      deckBlobPathname: stored.pathname, deckSubmittedAt: new Date(),
    }).where(and(eq(pitchApplications.id, application.id), eq(pitchApplications.userId, me.id)));

    const [event] = await db.select().from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, eventId));
    const link = { href: `${appUrl()}/dashboard/admin/pitch-competition/${eventId}?tab=applications`, label: "Open the competition" };
    await notifyApprovers(
      `Final pitch deck in: ${application.businessName}`,
      `${me.name} (${application.businessName}) submitted their final pitch deck for the ${eventTitle(event.name)}.\n\n${link.href}`,
      notifyHtml("Final pitch deck submitted", `<p><strong>${esc(me.name)}</strong> (${esc(application.businessName)}) submitted their final pitch deck for the ${esc(eventTitle(event.name))}.</p>`, link),
    );
    refresh(eventId);
    return { message: "Your final pitch deck is submitted.", error: "" };
  } catch (error) {
    console.error("submitDeck failed:", error);
    return { message: "", error: "We couldn't save your deck just now. Please try again." };
  }
}

const MAX_PHOTOS_PER_UPLOAD = 20;

/** Photos from the day. Open to people who took part, from the day of the competition on. */
export async function uploadPhotos(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const eventId = Number(fd.get("eventId"));
  const [event] = Number.isInteger(eventId) ? await db.select().from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, eventId)) : [];
  if (!event) return { message: "", error: "Competition not found." };
  if (!photosOpenFor(event)) return { message: "", error: "Photos can be added from the day of the competition." };
  if (!(await tookPart(eventId, me.id))) return { message: "", error: "Only people who took part in this competition can add photos." };

  try {
    let saved = 0;
    const problems: string[] = [];
    for (let i = 0; i < MAX_PHOTOS_PER_UPLOAD; i++) {
      const claimed = await claimUpload(fd, `photo_${i}`, "image", me.id);
      if (!claimed) continue;
      if (isClaimError(claimed)) { problems.push(claimed.error); continue; }
      await db.insert(pitchPhotos).values({ competitionEventId: eventId, userId: me.id, url: claimed.url, fileName: claimed.fileName, caption: null });
      saved++;
    }
    refresh(eventId);
    if (saved === 0) return { message: "", error: problems[0] ?? "Choose at least one photo." };
    return { message: `${saved} ${saved === 1 ? "photo" : "photos"} added. Thank you!`, error: problems.length ? `${problems.length} could not be added.` : "" };
  } catch (error) {
    console.error("uploadPhotos failed:", error);
    return { message: "", error: "We couldn't save your photos just now. Please try again." };
  }
}
