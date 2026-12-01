import Link from "next/link";
import { notFound } from "next/navigation";
import { getPitchEventDetail } from "../server-actions";
import { daysUntil, eventDate, eventTitle } from "../pitch-format";

export const dynamic = "force-dynamic";

const th = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-[#606060]";
const td = "px-4 py-3 align-top text-sm text-gray-900 break-words";

function Panel({ title, count, empty, children }: { title: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="hth-card overflow-hidden">
      <div className="flex items-baseline justify-between px-5 py-4">
        <h2 className="text-2xl text-gray-900">{title}</h2>
        <span className="text-sm font-semibold text-[#606060]">{count}</span>
      </div>
      {count === 0 ? <p className="border-t border-gray-200 px-5 py-6 text-sm text-[#606060]">{empty}</p> : <div className="overflow-x-auto border-t border-gray-200">{children}</div>}
    </section>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const STATUS_LABEL: Record<string, string> = { winner: "Chosen", participating: "Participating", assigned: "Assigned" };

export default async function PitchEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const id = Number(eventId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const detail = await getPitchEventDetail(id);
  if (!detail) notFound();
  const { event, isPast, winners, people, submissions, businesses } = detail;
  const chosen = businesses.filter((b) => b.status === "winner");
  const chosenCount = winners.length + chosen.length;

  return (
    <div className="space-y-8 p-6">
      <Link href="/dashboard/admin/pitch-competition" className="inline-block py-1 text-sm font-semibold text-[#910000] hover:underline">← All pitch competitions</Link>

      <header>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${isPast ? "bg-gray-200 text-gray-700" : "bg-[#f6e9e9] text-[#910000]"}`}>
            {isPast ? "Past" : "Upcoming"}
          </span>
          {isPast && <span className="text-sm text-[#606060]">View only</span>}
          {!isPast && event.startDate && <span className="text-sm text-[#606060]">{daysUntil(event.startDate) === 0 ? "Today" : `In ${daysUntil(event.startDate)} days`}</span>}
        </div>
        <h1 className="mt-3 text-5xl leading-none text-gray-900">{eventTitle(event.name)}</h1>
        <p className="mt-3 text-lg text-gray-800">{eventDate(event.startDate)}</p>
        {event.description && <p className="mt-1 text-[#606060]">{event.description}</p>}
      </header>

      <section aria-label="Numbers" className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Signed up", value: people.length },
          { label: "Submissions", value: submissions.length },
          { label: "Chosen", value: chosenCount },
        ].map((s) => (
          <div key={s.label} className="hth-card p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#606060]">{s.label}</p>
            <p className="mt-2 font-[family-name:var(--font-bebas-neue)] text-5xl leading-none text-gray-900">{s.value}</p>
          </div>
        ))}
      </section>

      <Panel title="Who was chosen" count={chosenCount} empty="Nobody has been recorded as chosen for this competition yet.">
        <table className="w-full">
          <thead className="bg-gray-50"><tr><th scope="col" className={th}>Place</th><th scope="col" className={th}>Business</th><th scope="col" className={th}>Owner</th></tr></thead>
          <tbody className="divide-y divide-gray-200">
            {winners.map((w) => (
              <tr key={`w${w.id}`}>
                <td className={`${td} font-semibold text-[#910000] whitespace-nowrap`}>{ordinal(w.place)} place</td>
                <td className={`${td} font-semibold`}>{w.businessName}</td>
                <td className={td}>{w.user ? w.user.name : <span className="text-[#606060]">No portal account</span>}</td>
              </tr>
            ))}
            {chosen.map((b) => (
              <tr key={b.id}><td className={td}>—</td><td className={`${td} font-semibold`}>{b.business.businessName}</td><td className={td}>{b.business.ownerName}</td></tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title="People signed up" count={people.length} empty="No members are linked to this competition yet.">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr><th scope="col" className={th}>Name</th><th scope="col" className={th}>Business</th><th scope="col" className={th}>Email</th><th scope="col" className={th}>Phone</th><th scope="col" className={th}>Account</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {people.map((p) => (
              <tr key={p.id}>
                <td className={`${td} font-semibold`}>{p.name}</td>
                <td className={td}>{p.businessName ?? "—"}</td>
                <td className={td}>{p.email}</td>
                <td className={td}>{p.phone ?? "—"}</td>
                <td className={`${td} capitalize`}>{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel title="Submissions" count={submissions.length} empty="No pitch submissions for this competition.">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr><th scope="col" className={th}>Project</th><th scope="col" className={th}>Submitted by</th><th scope="col" className={th}>Location</th><th scope="col" className={th}>Date</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {submissions.map((s) => (
              <tr key={s.id}>
                <td className={`${td} font-semibold`}>
                  <Link href={`/dashboard/admin/pitch-competition/projects/${s.id}`} className="text-[#910000] hover:underline">{s.projectName}</Link>
                </td>
                <td className={td}>{s.user.name}</td>
                <td className={td}>{s.projectLocation}</td>
                <td className={td}>{eventDate(s.submittedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {businesses.length > chosen.length && (
        <Panel title="Other businesses in this competition" count={businesses.length - chosen.length} empty="">
          <table className="w-full">
            <thead className="bg-gray-50"><tr><th scope="col" className={th}>Business</th><th scope="col" className={th}>Owner</th><th scope="col" className={th}>Status</th></tr></thead>
            <tbody className="divide-y divide-gray-200">
              {businesses.filter((b) => b.status !== "winner").map((b) => (
                <tr key={b.id}><td className={`${td} font-semibold`}>{b.business.businessName}</td><td className={td}>{b.business.ownerName}</td><td className={td}>{STATUS_LABEL[b.status ?? ""] ?? b.status ?? "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
