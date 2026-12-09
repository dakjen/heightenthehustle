import { redirect } from "next/navigation";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { callContexts, teamCalls, teamMembers } from "@/lib/calls";
import { OpenTimesForm, TeamCalls } from "@/app/dashboard/meetings/MeetingsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calls" };

export default async function CallsAdminPage() {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) redirect("/dashboard");
  const [calls, contexts, team] = await Promise.all([teamCalls(), callContexts(), teamMembers()]);

  return (
    <div className="space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Team</p>
        <h1 className="text-5xl leading-none text-gray-900">Calls</h1>
        <p className="mt-2 text-[#606060]">Open call times for a pitch competition, a support request or a class. Members book a time, or you set one call for the whole group. All times are Eastern.</p>
      </header>

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="mb-4 text-3xl text-gray-900">Coming up</h2>
        <TeamCalls calls={calls} />
      </section>

      <section aria-labelledby="open-heading" className="hth-card p-6">
        <h2 id="open-heading" className="mb-5 text-3xl text-gray-900">Open call times</h2>
        <OpenTimesForm contexts={contexts} team={team} meId={user.id} />
      </section>
    </div>
  );
}
