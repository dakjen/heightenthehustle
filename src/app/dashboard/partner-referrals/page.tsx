import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { partnersContactedBy, sentReferralsFor } from "@/lib/partners";
import { PartnerReferralList } from "@/app/dashboard/resources/PartnersClient";
import { toReferralRow } from "@/app/dashboard/resources/referral-rows";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your referrals" };

/** For a partner's own login: the members Heighten The Hustle has referred to them. */
export default async function PartnerReferralsPage() {
  const user = await requireUser();
  const mine = await partnersContactedBy(user.id);
  if (mine.length === 0) notFound();
  const referrals = await sentReferralsFor(mine.map((p) => p.id));

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">{mine.map((p) => p.name).join(" · ")}</p>
        <h1 className="text-5xl leading-none text-gray-900">Your referrals</h1>
        <p className="mt-2 max-w-2xl text-[#606060]">
          Members the Heighten The Hustle team has referred to you. Each one asked for the referral and agreed to share their details with you. Please use them only to follow up on this referral.
        </p>
      </header>
      <PartnerReferralList referrals={referrals.map((r) => toReferralRow(r, true))} />
    </div>
  );
}
