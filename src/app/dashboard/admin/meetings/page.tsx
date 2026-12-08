import { redirect } from "next/navigation";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { allMeetings, meetingMembers } from "@/lib/meetings";
import { ScheduleForm, TeamMeetingList } from "@/app/dashboard/meetings/MeetingsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meetings" };

export default async function MeetingsAdminPage() {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) redirect("/dashboard");
  const [all, members] = await Promise.all([allMeetings(), meetingMembers()]);
  const waiting = all.filter((m) => m.status === "requested");
  const upcoming = all.filter((m) => m.status === "scheduled" && !m.isPast);
  const past = all.filter((m) => m.status === "cancelled" || (m.status === "scheduled" && m.isPast)).reverse().slice(0, 50);

  return (
    <div className="space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Team</p>
        <h1 className="text-5xl leading-none text-gray-900">Meetings</h1>
        <p className="mt-2 text-[#606060]">Members ask for a meeting and you set the time, or schedule one with a member yourself. All times are Eastern.</p>
      </header>

      <section aria-labelledby="waiting-heading">
        <h2 id="waiting-heading" className="mb-1 text-3xl text-gray-900">Waiting on you ({waiting.length})</h2>
        <p className="mb-4 text-sm text-[#606060]">Pick a time and the member gets an email and a notification.</p>
        <TeamMeetingList meetings={waiting} empty="No meeting requests waiting." />
      </section>

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="mb-4 text-3xl text-gray-900">Coming up ({upcoming.length})</h2>
        <TeamMeetingList meetings={upcoming} empty="Nothing scheduled." />
      </section>

      <section aria-labelledby="new-heading" className="hth-card p-6">
        <h2 id="new-heading" className="mb-1 text-3xl text-gray-900">Schedule a meeting with a member</h2>
        <p className="mb-5 text-sm text-[#606060]">Saving this emails the member the time and place.</p>
        <ScheduleForm members={members} />
      </section>

      {past.length > 0 && (
        <section aria-labelledby="past-heading">
          <h2 id="past-heading" className="mb-4 text-3xl text-gray-900">Past and cancelled</h2>
          <TeamMeetingList meetings={past} empty="" />
        </section>
      )}
    </div>
  );
}
