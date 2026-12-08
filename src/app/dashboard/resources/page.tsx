import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { MEMBER_REFERRAL_LABEL, myReferrals, publishedPartners } from "@/lib/partners";
import { getPublishedResources } from "./actions";
import ResourcesClient from "./ResourcesClient";
import { PartnersSection } from "./PartnersClient";

export const dynamic = "force-dynamic";

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export default async function ResourcesPage() {
  const user = await requireUser();
  const [resources, partners, referrals, mine] = await Promise.all([
    getPublishedResources(),
    publishedPartners(),
    myReferrals(user.id),
    db.select({ id: businesses.id, name: businesses.businessName }).from(businesses).where(and(eq(businesses.userId, user.id), eq(businesses.isArchived, false))),
  ]);
  return (
    <ResourcesClient resources={resources}>
      <PartnersSection
        partners={partners.map((p) => ({ id: p.id, name: p.name, specialty: p.specialty, description: p.description, url: p.url, acceptsReferrals: p.acceptsReferrals }))}
        businesses={mine}
        myReferrals={referrals.map((r) => ({ id: r.id, partnerName: r.partner.name, status: MEMBER_REFERRAL_LABEL[r.status] ?? r.status, date: day.format(new Date(r.createdAt)) }))}
      />
    </ResourcesClient>
  );
}
