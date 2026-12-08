import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PHASE_LABEL, dateTime, eventDate, eventTitle, type PitchPhase } from "@/lib/pitch";
import { eventsWithPhase, myApplications } from "@/lib/pitch-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pitch Competition" };

const BADGE: Record<PitchPhase, string> = {
  draft: "bg-gray-200 text-gray-800",
  upcoming: "bg-amber-100 text-amber-900",
  open: "bg-green-100 text-green-900",
  closed: "bg-gray-800 text-white",
  past: "bg-gray-200 text-gray-700",
};

export default async function MemberPitchPage() {
  const user = await requireUser();
  const [all, applications, me] = await Promise.all([
    eventsWithPhase(),
    myApplications(user.id),
    db.query.users.findFirst({ where: eq(users.id, user.id), columns: { pitchEventIds: true } }),
  ]);
  const applied = new Map(applications.map((a) => [a.competitionEventId, a]));
  const mine = new Set([...applied.keys(), ...(me?.pitchEventIds ?? [])]);
  const time = (d: Date | null) => (d ? new Date(d).getTime() : Number.POSITIVE_INFINITY);

  const current = all.filter((e) => ["upcoming", "open", "closed"].includes(e.phase)).sort((a, b) => time(a.event.startDate) - time(b.event.startDate));
  const past = all.filter((e) => e.phase === "past" && mine.has(e.event.id)).sort((a, b) => time(b.event.startDate) - time(a.event.startDate));

  return (
    <div className="space-y-10 p-6">
      <header>
        <h1 className="text-5xl leading-none text-gray-900">Pitch Competition</h1>
        <p className="mt-2 text-[#606060]">See what&apos;s coming up, apply when applications open, and keep everything for your pitch in one place.</p>
      </header>

      <section aria-labelledby="current-heading">
        <h2 id="current-heading" className="mb-4 text-3xl text-gray-900">Coming up</h2>
        {current.length === 0 ? (
          <div className="hth-card p-8 text-center text-[#606060]">No pitch competitions are scheduled right now. We&apos;ll post the next one here.</div>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {current.map(({ event, settings, phase }) => {
              const app = applied.get(event.id);
              const chosen = app?.status === "accepted";
              return (
                <li key={event.id} className="hth-card flex flex-col p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${BADGE[phase]}`}>{PHASE_LABEL[phase]}</span>
                    {chosen && <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-green-900">You&apos;re pitching</span>}
                    {app && !chosen && <span className="rounded-full bg-gray-200 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-gray-800">You applied</span>}
                  </div>
                  <h3 className="mt-3 text-3xl leading-tight text-gray-900">{eventTitle(event.name)}</h3>
                  <p className="mt-1 text-gray-800">{[eventDate(event.startDate), settings?.eventTime].filter(Boolean).join(" · ")}</p>
                  {settings?.location && <p className="text-sm text-[#606060]">{settings.location}</p>}
                  <p className="mt-3 text-sm text-[#606060]">
                    {phase === "open" && (settings?.applicationsCloseAt ? `Applications close ${dateTime(settings.applicationsCloseAt)}.` : "Applications are open.")}
                    {phase === "upcoming" && (settings?.applicationsOpenAt ? `Applications open ${dateTime(settings.applicationsOpenAt)}.` : "Applications are not open yet.")}
                    {phase === "closed" && "Applications are closed."}
                  </p>
                  <div className="mt-5 flex-1" />
                  <Link href={`/dashboard/pitch-competition/${event.id}`}
                    className={phase === "open" && !app
                      ? "self-start rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000]"
                      : "self-start rounded-lg border-2 border-[#910000] px-5 py-2.5 font-semibold text-[#910000] hover:bg-[#910000] hover:text-white"}>
                    {chosen ? "Open my pitch page" : phase === "open" && !app ? "Apply now" : app ? "View my application" : "See details"}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section aria-labelledby="past-heading">
          <h2 id="past-heading" className="text-3xl text-gray-900">Your past competitions</h2>
          <p className="mb-4 mt-1 text-sm text-[#606060]">Took photos on the day? Open the competition and upload them.</p>
          <ul className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {past.map(({ event }) => (
              <li key={event.id}>
                <Link href={`/dashboard/pitch-competition/${event.id}`} className="flex flex-col gap-1 px-5 py-4 hover:bg-[#f6f6f6] sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    <span className="block font-semibold text-gray-900">{eventTitle(event.name)}</span>
                    <span className="block text-sm text-[#606060]">{eventDate(event.startDate)}</span>
                  </span>
                  <span className="text-sm font-semibold text-[#910000]">Upload your photos →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
