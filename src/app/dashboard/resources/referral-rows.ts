import { REFERRAL_STATUS_LABEL, type allReferrals } from "@/lib/partners";
import type { ReferralRow } from "./PartnersClient";

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

type Referral = Awaited<ReturnType<typeof allReferrals>>[number];

/** Flatten a referral for the list components. `forPartner` uses the date it was sent and partner-facing labels. */
export function toReferralRow(r: Referral, forPartner = false): ReferralRow {
  const partnerLabels: Record<string, string> = { sent: "New", contacted: "In touch", closed: "Closed" };
  return {
    id: r.id,
    partnerName: r.partner.name,
    member: r.user.name,
    email: r.user.email,
    phone: r.user.phone ?? "",
    businessName: r.businessName,
    businessFacts: r.business ? [r.business.businessIndustry, [r.business.city, r.business.state].filter(Boolean).join(", "), r.business.website].filter(Boolean).join(" · ") : "",
    message: r.message ?? "",
    status: r.status,
    statusLabel: forPartner ? partnerLabels[r.status] ?? r.status : REFERRAL_STATUS_LABEL[r.status] ?? r.status,
    date: day.format(new Date(forPartner && r.sentAt ? r.sentAt : r.createdAt)),
    teamNote: forPartner ? "" : r.teamNote ?? "",
    partnerNote: r.partnerNote ?? "",
  };
}
