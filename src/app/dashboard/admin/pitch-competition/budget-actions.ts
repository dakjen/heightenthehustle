"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { pitchBudgetItems, pitchCompetitionEvents } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { FormState } from "@/types/form-state";

const text = (fd: FormData, name: string, max: number) => {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
const idOf = (fd: FormData, name: string) => {
  const n = Number(fd.get(name));
  return Number.isInteger(n) && n > 0 ? n : 0;
};
const refresh = (eventId: number) => revalidatePath(`/dashboard/admin/pitch-competition/${eventId}`);
const NOT_READY = "If this is the first time using the Budget tab, the database update may not have been run yet.";

/** Add a sponsorship, an expense, a prize or a document link to a competition. */
export async function addBudgetItem(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const eventId = idOf(fd, "eventId");
  const kindRaw = fd.get("kind");
  const kind = kindRaw === "sponsorship" || kindRaw === "prize" || kindRaw === "document" ? kindRaw : "expense";
  const isDocument = kind === "document";
  const link = text(fd, "link", 500);
  const name = text(fd, "name", 200);
  const raw = text(fd, "amount", 30).replace(/[$,\s]/g, "");
  const amount = isDocument ? 0 : Number(raw);
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = kind === "sponsorship" ? "Who is the sponsor?" : kind === "prize" ? "Name the prize, like 1st place." : isDocument ? "Name it, like Final pitch decks." : "What is it for?";
  if (isDocument && !link) fieldErrors.link = "Paste the link to the file or folder.";
  if (link && !/^https?:\/\/\S+$/i.test(link)) fieldErrors.link = "Paste the full link, starting with https://";
  if (!isDocument && (!raw || !Number.isFinite(amount) || amount < 0 || amount > 10_000_000)) fieldErrors.amount = "Enter a dollar amount, like 2500 or 2500.00.";
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };
  try {
    const [event] = eventId ? await db.select({ id: pitchCompetitionEvents.id }).from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, eventId)) : [];
    if (!event) return { message: "", error: "Competition not found." };
    await db.insert(pitchBudgetItems).values({
      competitionEventId: eventId, kind, name, amountCents: Math.round(amount * 100),
      isSettled: fd.get("isSettled") === "on", linkUrl: link || null, notes: text(fd, "notes", 2000) || null, createdById: me.id,
    });
    refresh(eventId);
    return { message: `Added: ${name}`, error: "" };
  } catch (error) {
    console.error("addBudgetItem failed:", error);
    return { message: "", error: `Could not add it. ${NOT_READY}` };
  }
}

/** Mark a sponsorship received, an expense paid or a prize given out (or undo that), or remove the line. */
export async function changeBudgetItem(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = idOf(fd, "itemId");
  if (!id) return;
  try {
    const [item] = await db.select().from(pitchBudgetItems).where(eq(pitchBudgetItems.id, id));
    if (!item) return;
    if (fd.get("do") === "remove") await db.delete(pitchBudgetItems).where(eq(pitchBudgetItems.id, id));
    else if (fd.get("do") === "toggle") await db.update(pitchBudgetItems).set({ isSettled: !item.isSettled }).where(eq(pitchBudgetItems.id, id));
    refresh(item.competitionEventId);
  } catch (error) {
    console.error("changeBudgetItem failed:", error);
  }
}
