import { redirect } from "next/navigation";
import { isStaff, requireUser } from "@/lib/auth";
import { myMeetings } from "@/lib/meetings";
import { MemberMeetingList, RequestMeetingForm } from "./MeetingsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meetings" };

export default async function MeetingsPage() {
  const user = await requireUser();
  if (isStaff(user)) redirect("/dashboard/admin/meetings");
  const all = await myMeetings(user.id);
  const upcoming = all.filter((m) => m.status === "scheduled" && !m.isPast);
  const waiting = all.filter((m) => m.status === "requested");
  const past = all.filter((m) => m.status === "cancelled" || (m.status === "scheduled" && m.isPast)).reverse();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Talk to us</p>
        <h1 className="text-5xl leading-none text-gray-900">Meetings</h1>
        <p className="mt-2 text-[#606060]">Ask for time with the Heighten The Hustle team. We pick a time from what you tell us and confirm it here and by email.</p>
      </header>

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="mb-4 text-3xl text-gray-900">Coming up ({upcoming.length})</h2>
        <MemberMeetingList meetings={upcoming} empty="No meetings scheduled yet." />
      </section>

      {waiting.length > 0 && (
        <section aria-labelledby="waiting-heading">
          <h2 id="waiting-heading" className="mb-4 text-3xl text-gray-900">Waiting for a time ({waiting.length})</h2>
          <MemberMeetingList meetings={waiting} empty="" />
        </section>
      )}

      <section aria-labelledby="ask-heading" className="hth-card p-6">
        <h2 id="ask-heading" className="mb-5 text-3xl text-gray-900">Ask for a meeting</h2>
        <RequestMeetingForm />
      </section>

      {past.length > 0 && (
        <section aria-labelledby="past-heading">
          <h2 id="past-heading" className="mb-4 text-3xl text-gray-900">Past and cancelled</h2>
          <MemberMeetingList meetings={past} empty="" />
        </section>
      )}
    </div>
  );
}
