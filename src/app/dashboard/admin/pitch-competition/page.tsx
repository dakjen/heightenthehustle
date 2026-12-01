import Link from "next/link";
import { redirect } from "next/navigation";
import { getPitchDashboard, type PitchEventSummary } from "./server-actions";
import { PHASE_LABEL, dateTime, daysUntil, eventDate, eventTitle, type PitchPhase } from "@/lib/pitch";
import CreateEventButton from "./CreateEventButton";

export const dynamic = "force-dynamic";

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="hth-card p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#606060]">{label}</p>
      <p className="mt-2 font-[family-name:var(--font-bebas-neue)] text-5xl leading-none text-gray-900">{value}</p>
      {note && <p className="mt-2 text-sm text-[#606060]">{note}</p>}
    </div>
  );
}

const PHASE_STYLE: Record<PitchPhase, string> = {
  draft: "bg-gray-200 text-gray-800",
  upcoming: "bg-amber-100 text-amber-900",
  open: "bg-green-100 text-green-900",
  closed: "bg-gray-800 text-white",
  past: "bg-gray-200 text-gray-700",
};

/** Past competitions: people linked to it and who won. Upcoming ones: applications and who is pitching. */
function Counts({ event }: { event: PitchEventSummary }) {
  const items = event.isPast
    ? [["Signed up", event.signedUp + event.applications], ["Pitched", event.accepted], ["Winners", event.chosen]]
    : [["Applications", event.applications], ["Chosen to pitch", event.accepted]];
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex gap-1.5"><dt className="text-[#606060]">{label}</dt><dd className="font-semibold">{value}</dd></div>
      ))}
    </dl>
  );
}

export default async function PitchCompetitionPage() {
  const data = await getPitchDashboard();
  if (!data) redirect("/dashboard");
  const { upcoming, past } = data;

  const next = upcoming.find((e) => e.startDate) ?? upcoming[0];
  const applicationsUpcoming = upcoming.reduce((n, e) => n + e.applications, 0);
  const openNow = upcoming.filter((e) => e.phase === "open").length;
  const signedUpAllTime = [...upcoming, ...past].reduce((n, e) => n + e.signedUp + e.applications, 0);

  return (
    <div className="space-y-10 p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Admin</p>
          <h1 className="text-5xl leading-none text-gray-900">Pitch Competitions</h1>
          <p className="mt-2 text-[#606060]">Everything about HTH pitch competitions in one place.</p>
        </div>
        <CreateEventButton />
      </header>

      {/* Numbers */}
      <section aria-label="At a glance" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="hth-card p-5 sm:col-span-2 xl:col-span-1 border-l-4 !border-l-[#910000]">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#606060]">Next competition</p>
          {next ? (
            <>
              <p className="mt-2 text-lg font-semibold leading-snug text-gray-900">{eventTitle(next.name)}</p>
              <p className="mt-1 text-sm text-[#606060]">
                {eventDate(next.startDate)}
                {next.startDate && <> · {daysUntil(next.startDate) === 0 ? "today" : `in ${daysUntil(next.startDate)} days`}</>}
              </p>
            </>
          ) : (
            <p className="mt-2 text-lg font-semibold text-gray-900">None scheduled</p>
          )}
        </div>
        <Stat label="Upcoming" value={upcoming.length} note={upcoming.length === 1 ? "competition scheduled" : "competitions scheduled"} />
        <Stat label="Applications" value={applicationsUpcoming} note={openNow ? `for upcoming competitions · ${openNow} taking applications now` : "for upcoming competitions · none open right now"} />
        <Stat label="All time" value={signedUpAllTime} note={`people signed up across ${upcoming.length + past.length} competitions`} />
      </section>

      {/* Upcoming */}
      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="text-3xl text-gray-900 mb-4">Upcoming</h2>
        {upcoming.length === 0 ? (
          <div className="hth-card p-8 text-center text-[#606060]">
            No upcoming pitch competitions. Add one with &ldquo;New competition&rdquo; and it will show here.
          </div>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {upcoming.map((event) => (
              <li key={event.id}>
                <Link href={`/dashboard/admin/pitch-competition/${event.id}`} className="hth-card block p-6 hover:border-[#910000] transition-colors">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${PHASE_STYLE[event.phase]}`}>{PHASE_LABEL[event.phase]}</span>
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#910000]">{[eventDate(event.startDate), event.eventTime].filter(Boolean).join(" · ")}</span>
                  </div>
                  <h3 className="mt-2 text-2xl leading-tight text-gray-900">{eventTitle(event.name)}</h3>
                  {event.location && <p className="mt-1 text-sm text-gray-800">{event.location}</p>}
                  <p className="mt-2 text-sm text-[#606060]">
                    {event.phase === "draft" && "Not published. Only the team can see it."}
                    {event.phase === "upcoming" && (event.applicationsOpenAt ? `Applications open ${dateTime(event.applicationsOpenAt)}.` : "Published. No application opening date set.")}
                    {event.phase === "open" && (event.applicationsCloseAt ? `Applications close ${dateTime(event.applicationsCloseAt)}.` : "Applications open, no closing date set.")}
                    {event.phase === "closed" && "Applications closed. Ready for review."}
                  </p>
                  <div className="mt-4 border-t border-gray-200 pt-4"><Counts event={event} /></div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Past */}
      <section aria-labelledby="past-heading">
        <h2 id="past-heading" className="text-3xl text-gray-900">Past pitch competitions</h2>
        <p className="mt-1 mb-4 text-sm text-[#606060]">Finished competitions. Open one to see who signed up and who was chosen. These are view-only.</p>
        {past.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-[#606060]">Nothing here yet. Competitions move here after their date.</div>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 divide-y divide-gray-200">
            {past.map((event) => (
              <li key={event.id}>
                <Link href={`/dashboard/admin/pitch-competition/${event.id}`} className="group flex flex-col gap-2 px-5 py-4 text-gray-600 hover:bg-white hover:text-gray-900 transition-colors sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold">{eventTitle(event.name)}</p>
                    <p className="text-sm">{eventDate(event.startDate)}</p>
                  </div>
                  <div className="flex items-center gap-6">
                    <Counts event={event} />
                    <span aria-hidden="true" className="text-gray-400 group-hover:text-[#910000]">→</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
