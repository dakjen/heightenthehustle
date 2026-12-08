"use server";

import { notifyUser } from "@/lib/notifications";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { businesses, partnerReferrals, partners, users } from "@/db/schema";
import { getSession } from "@/lib/session";
import { requireStaff } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { appUrl, esc, notifyApprovers, notifyHtml } from "@/lib/notify";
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
  revalidatePath("/dashboard/resources");
  revalidatePath("/dashboard/admin/partners");
  revalidatePath("/dashboard/partner-referrals");
};

// ---------- Members ----------

/** A member asks to be referred to a partner. It goes to the team first; the partner sees nothing yet. */
export async function requestReferral(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const me = session.user;
  const partnerId = idOf(fd, "partnerId");
  const message = text(fd, "message");
  if (fd.get("consent") !== "on") return { message: "", error: "Tick the box to let us share your details with this partner.", fieldErrors: { consent: "Please confirm." } };
  if (!message) return { message: "", error: "Tell us briefly what you need help with.", fieldErrors: { message: "Tell us what you need." } };

  try {
    const [partner] = await db.select().from(partners).where(and(eq(partners.id, partnerId), eq(partners.isPublished, true)));
    if (!partner || !partner.acceptsReferrals) return { message: "", error: "That partner isn't taking referrals right now." };

    const open = await db.select({ id: partnerReferrals.id }).from(partnerReferrals)
      .where(and(eq(partnerReferrals.partnerId, partnerId), eq(partnerReferrals.userId, me.id), eq(partnerReferrals.status, "requested")));
    if (open.length) return { message: "", error: `You already have a request in for ${partner.name}. Our team is reviewing it.` };

    const mine = await db.select().from(businesses).where(and(eq(businesses.userId, me.id), eq(businesses.isArchived, false)));
    const business = mine.find((b) => b.id === idOf(fd, "businessId")) ?? (mine.length === 1 ? mine[0] : null);
    const [account] = await db.select({ businessName: users.businessName }).from(users).where(eq(users.id, me.id));
    const businessName = business?.businessName ?? account?.businessName ?? me.name;

    await db.insert(partnerReferrals).values({ partnerId, userId: me.id, businessId: business?.id ?? null, businessName, message });

    const link = { href: `${appUrl()}/dashboard/admin/partners`, label: "Review the request" };
    await notifyApprovers(
      `Referral request: ${businessName} to ${partner.name}`,
      `${me.name} (${businessName}) asked to be referred to ${partner.name}.\n\nWhat they need: ${message}\n\nReview: ${link.href}`,
      notifyHtml("New referral request", `<p><strong>${esc(me.name)}</strong> (${esc(businessName)}) asked to be referred to <strong>${esc(partner.name)}</strong>.</p><p><strong>What they need:</strong> ${esc(message)}</p>`, link),
    );
    refresh();
    return { message: `Request sent. Our team will review it and connect you with ${partner.name}.`, error: "" };
  } catch (error) {
    console.error("requestReferral failed:", error);
    return { message: "", error: "We couldn't send your request just now. Please try again." };
  }
}

// ---------- Team ----------

/** Add or edit a partner. */
export async function savePartner(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const id = idOf(fd, "partnerId");
  const name = text(fd, "name", 120);
  const url = text(fd, "url", 500);
  const contactEmail = text(fd, "contactEmail", 254).toLowerCase();
  const loginEmail = text(fd, "loginEmail", 254).toLowerCase();
  const fieldErrors: Record<string, string> = {};
  if (!name) fieldErrors.name = "Give the partner a name.";
  if (url && !/^https?:\/\/\S+$/i.test(url)) fieldErrors.url = "Start the link with https://";
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) fieldErrors.contactEmail = "Enter a valid email address.";

  // The partner's portal login, if they have one: looked up by the email on their account.
  let contactUserId: number | null = null;
  if (loginEmail) {
    const [account] = await db.select({ id: users.id, status: users.status }).from(users).where(sql`lower(${users.email}) = ${loginEmail}`);
    if (!account) fieldErrors.loginEmail = "No portal account uses that email. They need to request an account first.";
    else if (account.status !== "approved") fieldErrors.loginEmail = "That account hasn't been approved yet.";
    else contactUserId = account.id;
  }
  if (Object.keys(fieldErrors).length) return { message: "", error: "Please fix the highlighted fields.", fieldErrors };

  const values = {
    name,
    specialty: text(fd, "specialty", 120) || null,
    description: text(fd, "description") || null,
    url: url || null,
    contactName: text(fd, "contactName", 120) || null,
    contactEmail: contactEmail || null,
    contactUserId,
    acceptsReferrals: fd.get("acceptsReferrals") === "on",
    isPublished: fd.get("isPublished") === "on",
  };
  try {
    if (id) await db.update(partners).set(values).where(eq(partners.id, id));
    else await db.insert(partners).values(values);
    refresh();
    revalidatePath("/dashboard", "layout");
    return { message: id ? "Partner saved." : `${name} added.`, error: "" };
  } catch (error) {
    console.error("savePartner failed:", error);
    return { message: "", error: "Could not save the partner. If this is the first time using this page, the database update may not have been run yet." };
  }
}

/** The team's decision on a request: send it to the partner, or don't. Sending emails the partner and the member. */
export async function decideReferral(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff();
  const id = idOf(fd, "referralId");
  const action = text(fd, "do", 20);
  const teamNote = text(fd, "teamNote");
  try {
    const referral = id ? await db.query.partnerReferrals.findFirst({
      where: eq(partnerReferrals.id, id),
      with: { partner: true, user: { columns: { name: true, email: true, phone: true } } },
    }) : undefined;
    if (!referral) return { message: "", error: "Referral not found." };

    if (action === "note") {
      await db.update(partnerReferrals).set({ teamNote: teamNote || null }).where(eq(partnerReferrals.id, id));
      refresh();
      return { message: "Note saved.", error: "" };
    }
    if (action === "decline") {
      await db.update(partnerReferrals).set({ status: "declined", teamNote: teamNote || null, updatedAt: new Date() }).where(eq(partnerReferrals.id, id));
      refresh();
      return { message: "Marked as not sent. Nothing was emailed.", error: "" };
    }
    if (action !== "send") return { message: "", error: "Choose what to do." };
    if (referral.status !== "requested" && referral.status !== "declined") return { message: "", error: "This one has already been sent." };

    const { partner, user } = referral;
    await db.update(partnerReferrals).set({ status: "sent", sentAt: new Date(), teamNote: teamNote || null, updatedAt: new Date() }).where(eq(partnerReferrals.id, id));

    await notifyUser(referral.userId, { title: `We've referred you to ${partner.name}`, body: "They'll reach out to you directly. If you don't hear from them, message our team.", href: "/dashboard/resources" });
    await notifyUser([partner.contactUserId], { title: `New referral: ${referral.businessName}`, body: referral.message, href: "/dashboard/partner-referrals" });

    // Tell the partner. With a portal login they read the details there; without one, the email carries them.
    let partnerTold = "The partner has no contact email, so tell them yourself.";
    if (partner.contactEmail) {
      const hasLogin = Boolean(partner.contactUserId);
      const link = hasLogin ? { href: `${appUrl()}/dashboard/partner-referrals`, label: "See the referral" } : undefined;
      const details = `Name: ${user.name}\nBusiness: ${referral.businessName}\nEmail: ${user.email}\nPhone: ${user.phone ?? "not given"}\n\nWhat they need: ${referral.message ?? ""}`;
      const detailsHtml = `<p><strong>Name:</strong> ${esc(user.name)}<br/><strong>Business:</strong> ${esc(referral.businessName)}<br/><strong>Email:</strong> ${esc(user.email)}<br/><strong>Phone:</strong> ${esc(user.phone ?? "not given")}</p><p><strong>What they need:</strong> ${esc(referral.message)}</p>`;
      const result = await sendEmail({
        to: { email: partner.contactEmail, name: partner.contactName ?? partner.name },
        subject: `New referral from Heighten The Hustle: ${referral.businessName}`,
        text: `Hi ${partner.contactName ?? partner.name},\n\nHeighten The Hustle is referring a member to you.\n\n${hasLogin ? `Sign in to see their details: ${link!.href}` : details}\n\nThey asked for this referral and agreed to share their details with you.\n\nThe Heighten The Hustle team`,
        html: notifyHtml("New referral from Heighten The Hustle", `<p>Hi ${esc(partner.contactName ?? partner.name)},</p><p>Heighten The Hustle is referring a member to you.</p>${hasLogin ? "<p>Sign in to the portal to see their details.</p>" : detailsHtml}<p>They asked for this referral and agreed to share their details with you.</p>`, link),
      });
      partnerTold = result.sent ? `${partner.name} was emailed.` : `The email to ${partner.name} could not be sent, so tell them yourself.`;
    }
    await sendEmail({
      to: { email: user.email, name: user.name },
      subject: `We've referred you to ${partner.name}`,
      text: `Hi ${user.name},\n\nWe've passed your details to ${partner.name}. They'll reach out to you directly.${partner.url ? `\n\n${partner.url}` : ""}\n\nIf you don't hear from them, message our team in the portal.\n\nThe Heighten The Hustle team`,
      html: notifyHtml(`We've referred you to ${esc(partner.name)}`, `<p>Hi ${esc(user.name)},</p><p>We've passed your details to <strong>${esc(partner.name)}</strong>. They'll reach out to you directly.</p><p>If you don't hear from them, message our team in the portal.</p>`),
    });
    refresh();
    return { message: `Referral sent. ${partnerTold} The member was emailed too.`, error: "" };
  } catch (error) {
    console.error("decideReferral failed:", error);
    return { message: "", error: "Could not update the referral." };
  }
}

// ---------- Partners ----------

/** The partner's own update on a referral sent to them. Only the partner's linked login (or staff) can do this. */
export async function updateReferralAsPartner(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user) return { message: "", error: "Please sign in again." };
  const id = idOf(fd, "referralId");
  const status = text(fd, "status", 20);
  if (!["sent", "contacted", "closed"].includes(status)) return { message: "", error: "Choose a status." };
  try {
    const referral = id ? await db.query.partnerReferrals.findFirst({ where: eq(partnerReferrals.id, id), with: { partner: { columns: { contactUserId: true } } } }) : undefined;
    // Only referrals the team has already sent on, and only to this partner's own login.
    if (!referral || referral.partner.contactUserId !== session.user.id || !["sent", "contacted", "closed"].includes(referral.status)) {
      return { message: "", error: "That referral isn't yours to update." };
    }
    await db.update(partnerReferrals).set({ status, partnerNote: text(fd, "partnerNote") || null, updatedAt: new Date() }).where(eq(partnerReferrals.id, id));
    refresh();
    return { message: "Saved.", error: "" };
  } catch (error) {
    console.error("updateReferralAsPartner failed:", error);
    return { message: "", error: "Could not save." };
  }
}
