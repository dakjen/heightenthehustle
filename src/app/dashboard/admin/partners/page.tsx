import { redirect } from "next/navigation";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { allPartners, allReferrals } from "@/lib/partners";
import { PartnerAdminList, PartnerForm, TeamReferralList } from "@/app/dashboard/resources/PartnersClient";
import { toReferralRow } from "@/app/dashboard/resources/referral-rows";

export const dynamic = "force-dynamic";

export default async function PartnersAdminPage() {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) redirect("/dashboard");
  const [partners, referrals] = await Promise.all([allPartners(), allReferrals()]);
  const waiting = referrals.filter((r) => r.status === "requested");
  const rest = referrals.filter((r) => r.status !== "requested");

  return (
    <div className="space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Team</p>
        <h1 className="text-5xl leading-none text-gray-900">Partners &amp; Referrals</h1>
        <p className="mt-2 text-[#606060]">The partners members see on the Resources page, and the referrals you send them.</p>
      </header>

      <section aria-labelledby="waiting-heading">
        <h2 id="waiting-heading" className="mb-1 text-3xl text-gray-900">Waiting on you ({waiting.length})</h2>
        <p className="mb-4 text-sm text-[#606060]">Members asked for these referrals. The partner sees nothing until you send it.</p>
        <TeamReferralList referrals={waiting.map((r) => toReferralRow(r))} />
      </section>

      {rest.length > 0 && (
        <section aria-labelledby="sent-heading">
          <h2 id="sent-heading" className="mb-4 text-3xl text-gray-900">Sent and closed ({rest.length})</h2>
          <TeamReferralList referrals={rest.map((r) => toReferralRow(r))} />
        </section>
      )}

      <section aria-labelledby="partners-heading">
        <h2 id="partners-heading" className="mb-4 text-3xl text-gray-900">Partners ({partners.length})</h2>
        <PartnerAdminList partners={partners.map((p) => ({
          id: p.id, name: p.name, specialty: p.specialty, description: p.description, url: p.url, acceptsReferrals: p.acceptsReferrals,
          contactName: p.contactName, contactEmail: p.contactEmail, loginEmail: p.contactUser?.email ?? null, isPublished: p.isPublished,
          referralCount: referrals.filter((r) => r.partnerId === p.id).length,
        }))} />
      </section>

      <section aria-labelledby="add-heading" className="hth-card p-6">
        <h2 id="add-heading" className="mb-5 text-3xl text-gray-900">Add a partner</h2>
        <PartnerForm />
      </section>
    </div>
  );
}
