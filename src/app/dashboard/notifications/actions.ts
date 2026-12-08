"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { getSession } from "@/lib/session";
import { requireStaff } from "@/lib/auth";
import { AUDIENCES, markSeen } from "@/lib/notifications";
import { appUrl, esc, notifyHtml, notifyMembers } from "@/lib/notify";
import { FormState } from "@/types/form-state";

/** Called when someone opens the Notifications page: clears the red count on the bell. */
export async function markNotificationsSeen(): Promise<void> {
  const session = await getSession();
  if (!session?.user) return;
  await markSeen(session.user.id);
  revalidatePath("/dashboard", "layout");
}

/** The team posts an announcement. It shows on the Notifications page for the chosen audience. */
export async function postAnnouncement(_prev: FormState, fd: FormData): Promise<FormState> {
  const me = await requireStaff();
  const get = (name: string, max: number) => {
    const v = fd.get(name);
    return typeof v === "string" ? v.trim().slice(0, max) : "";
  };
  const title = get("title", 140);
  const body = get("body", 4000);
  const linkUrl = get("linkUrl", 500);
  const audienceRaw = get("audience", 20);
  const audience = (AUDIENCES as readonly string[]).includes(audienceRaw) ? audienceRaw : "everyone";
  const fieldErrors: Record<string, string> = {};
  if (!title) fieldErrors.title = "Give it a headline.";
  if (!body) fieldErrors.body = "Write the announcement.";
  if (linkUrl && !/^https?:\/\/\S+$/i.test(linkUrl)) fieldErrors.linkUrl = "Start the link with https://";
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  try {
    await db.insert(announcements).values({ title, body, linkUrl: linkUrl || null, audience, authorId: me.id });
    await markSeen(me.id); // your own post is not news to you
  } catch (error) {
    console.error("postAnnouncement failed:", error);
    return { message: "", error: "Could not post it. If this is the first time using this page, the database update may not have been run yet." };
  }

  let emailed = "";
  if (fd.get("alsoEmail") === "on" && audience !== "team") {
    const link = { href: `${appUrl()}/dashboard/notifications`, label: "Read it in the portal" };
    const count = await notifyMembers(title, `${title}\n\n${body}\n\n${link.href}`, notifyHtml(esc(title), `<p style="white-space:pre-wrap">${esc(body)}</p>`, link));
    emailed = ` Emailed to ${count} member${count === 1 ? "" : "s"}.`;
  }
  revalidatePath("/dashboard", "layout");
  return { message: `Posted.${emailed}`, error: "" };
}

export async function deleteAnnouncement(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const id = Number(fd.get("announcementId"));
  if (!Number.isInteger(id) || id <= 0) return { message: "", error: "Announcement not found." };
  try {
    await db.delete(announcements).where(eq(announcements.id, id));
    revalidatePath("/dashboard", "layout");
    return { message: "Removed.", error: "" };
  } catch (error) {
    console.error("deleteAnnouncement failed:", error);
    return { message: "", error: "Could not remove it." };
  }
}
