/**
 * Partner and referral reads. Fail-soft: if the tables are not there yet
 * (db:apply not run), pages load as if there were no partners.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { partnerReferrals, partners, type Partner } from "@/db/schema";

export const REFERRAL_STATUSES = ["requested", "sent", "contacted", "closed", "declined"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

/** What the team sees. */
export const REFERRAL_STATUS_LABEL: Record<string, string> = {
  requested: "Needs your OK",
  sent: "Sent to partner",
  contacted: "Partner made contact",
  closed: "Closed",
  declined: "Not sent",
};

/** What the member sees. */
export const MEMBER_REFERRAL_LABEL: Record<string, string> = {
  requested: "Request received",
  sent: "Referred. They'll be in touch",
  contacted: "In touch with you",
  closed: "Closed",
  declined: "Not referred. Our team will follow up",
};

async function soft<T>(what: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`Partners: could not read ${what} (has db:apply been run?):`, error);
    return fallback;
  }
}

export function publishedPartners(): Promise<Partner[]> {
  return soft("partners", () => db.select().from(partners).where(eq(partners.isPublished, true)).orderBy(asc(partners.position), asc(partners.name)), []);
}

export function allPartners() {
  return soft("partners", () => db.query.partners.findMany({ with: { contactUser: { columns: { id: true, name: true, email: true } } }, orderBy: [asc(partners.position), asc(partners.name)] }), []);
}

/** Partners this portal user is the contact for. */
export function partnersContactedBy(userId: number): Promise<Partner[]> {
  return soft("partner contact", () => db.select().from(partners).where(eq(partners.contactUserId, userId)), []);
}

export function myReferrals(userId: number) {
  return soft("referrals", () => db.query.partnerReferrals.findMany({ where: eq(partnerReferrals.userId, userId), with: { partner: { columns: { name: true } } }, orderBy: [desc(partnerReferrals.createdAt)] }), []);
}

const referralDetail = {
  partner: { columns: { id: true, name: true } },
  user: { columns: { id: true, name: true, email: true, phone: true } },
  business: { columns: { businessName: true, businessIndustry: true, city: true, state: true, website: true } },
} as const;

export function allReferrals() {
  return soft("referrals", () => db.query.partnerReferrals.findMany({ with: referralDetail, orderBy: [desc(partnerReferrals.createdAt)] }), []);
}

/** Referrals the team has sent on to these partners. Requests still waiting on the team are never included. */
export function sentReferralsFor(partnerIds: number[]) {
  if (partnerIds.length === 0) return Promise.resolve([]);
  return soft("referrals", () =>
    db.query.partnerReferrals.findMany({
      where: and(inArray(partnerReferrals.partnerId, partnerIds), inArray(partnerReferrals.status, ["sent", "contacted", "closed"])),
      with: referralDetail,
      orderBy: [desc(partnerReferrals.sentAt)],
    }), []);
}
