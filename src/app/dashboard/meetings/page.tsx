import { redirect } from "next/navigation";
import { isStaff, requireUser } from "@/lib/auth";
import { memberCalls } from "@/lib/calls";
import { MemberCalls } from "./MeetingsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calls" };

export default async function CallsPage() {
  const user = await requireUser();
  if (isStaff(user)) redirect("/dashboard/admin/meetings");
  const calls = await memberCalls(user.id);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Talk to us</p>
        <h1 className="text-5xl leading-none text-gray-900">Calls</h1>
        <p className="mt-2 text-[#606060]">Your calls with the Heighten The Hustle team, and open times you can book.</p>
      </header>
      {calls.length > 0 ? <MemberCalls calls={calls} /> : (
        <div className="hth-card p-8">
          <p className="text-2xl text-gray-900">No calls right now</p>
          <p className="mt-2 text-[#4b4b4b]">Times show up here when our team opens them for you:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[#4b4b4b]">
            <li>a prep call before a pitch competition you&apos;ve been chosen for</li>
            <li>a call about a support request you sent</li>
            <li>a call for a class you&apos;re enrolled in</li>
          </ul>
          <p className="mt-3 text-[#4b4b4b]">You&apos;ll get a notification and an email when there&apos;s a time to pick.</p>
        </div>
      )}
    </div>
  );
}
