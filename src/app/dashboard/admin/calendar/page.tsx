import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { cohorts, pitchCompetitionEvents } from "@/db/schema";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { teamCalls } from "@/lib/calls";
import { eventTitle } from "@/lib/pitch";
import { settingsByEvent } from "@/lib/pitch-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendar" };

const TZ = "America/New_York";
interface Entry { at: Date; allDay: boolean; kind: string; title: string; detail?: string; href: string }
const KIND_STYLE: Record<string, string> = {
  Call: "bg-blue-100 text-blue-900",
  "Pitch competition": "bg-[#f6e9e9] text-[#910000]",
  Deadline: "bg-amber-100 text-amber-900",
  Class: "bg-green-100 text-green-900",
};

async function soft<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  try { return await run(); } catch (error) { console.warn("Calendar: a read failed:", error); return fallback; }
}

/** One Heighten The Hustle calendar: every call, competition date, deadline and cohort date, soonest first. */
export default async function TeamCalendarPage() {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) redirect("/dashboard");

  const [calls, events, settings, cohortRows] = await Promise.all([
    teamCalls(),
    soft(() => db.select().from(pitchCompetitionEvents), []),
    settingsByEvent(),
    soft(() => db.select().from(cohorts), []),
  ]);

  const entries: Entry[] = [];
  for (const c of calls) {
    const who = c.isGroup ? "Group call" : c.booked.length ? `Booked by ${c.booked.map((b) => b.name).join(", ")}` : "Open, nobody booked yet";
    entries.push({ at: new Date(c.startsAt), allDay: false, kind: "Call", title: `${c.kindLabel}: ${c.context}`, detail: `${c.durationMin} minutes${c.hostName ? ` · with ${c.hostName}` : ""} · ${who}`, href: "/dashboard/admin/meetings" });
  }
  for (const e of events) {
    const href = `/dashboard/admin/pitch-competition/${e.id}`;
    const name = eventTitle(e.name);
    const s = settings.get(e.id);
    if (e.startDate) entries.push({ at: e.startDate, allDay: true, kind: "Pitch competition", title: name, detail: [s?.eventTime, s?.location].filter(Boolean).join(" · ") || undefined, href });
    if (s?.applicationsOpenAt) entries.push({ at: s.applicationsOpenAt, allDay: false, kind: "Deadline", title: `Applications open: ${name}`, href });
    if (s?.applicationsCloseAt) entries.push({ at: s.applicationsCloseAt, allDay: false, kind: "Deadline", title: `Applications close: ${name}`, href });
    if (s?.deckDueAt) entries.push({ at: s.deckDueAt, allDay: false, kind: "Deadline", title: `Final pitch decks due: ${name}`, href });
  }
  for (const c of cohortRows) {
    if (c.startDate) entries.push({ at: c.startDate, allDay: true, kind: "Class", title: `${c.name} starts`, href: "/dashboard/admin/hth-class/cohorts" });
    if (c.endDate) entries.push({ at: c.endDate, allDay: true, kind: "Class", title: `${c.name} ends`, href: "/dashboard/admin/hth-class/cohorts" });
  }

  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
  const today = dayKey(new Date());
  const upcoming = entries.filter((e) => dayKey(e.at) >= today).sort((a, b) => a.at.getTime() - b.at.getTime());
  const days = [...new Set(upcoming.map((e) => dayKey(e.at)))];

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">Team</p>
        <h1 className="text-5xl leading-none text-gray-900">Heighten The Hustle calendar</h1>
        <p className="mt-2 text-[#606060]">Everything with a date, in one place: calls, pitch competitions, deadlines and class cohorts. All times are Eastern.</p>
      </header>

      {days.length === 0 && <p className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-[#606060]">Nothing coming up.</p>}

      {days.map((day) => {
        const first = upcoming.find((e) => dayKey(e.at) === day)!;
        return (
          <section key={day} aria-label={day}>
            <h2 className="mb-3 text-2xl text-gray-900">
              {first.at.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: TZ })}
              {day === today && <span className="ml-3 rounded-full bg-[#910000] px-2.5 py-0.5 align-middle text-xs font-semibold uppercase tracking-wider text-white">Today</span>}
            </h2>
            <ul className="space-y-2">
              {upcoming.filter((e) => dayKey(e.at) === day).map((e, i) => (
                <li key={i} className="hth-card flex flex-wrap items-start gap-x-5 gap-y-1 p-4">
                  <p className="w-24 shrink-0 font-semibold text-gray-900">{e.allDay ? "All day" : e.at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ })}</p>
                  <div className="min-w-0 flex-1">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${KIND_STYLE[e.kind] ?? "bg-gray-200 text-gray-800"}`}>{e.kind}</span>
                    <p className="mt-1"><Link href={e.href} className="font-semibold text-gray-900 hover:text-[#910000] hover:underline">{e.title}</Link></p>
                    {e.detail && <p className="text-sm text-[#4b4b4b]">{e.detail}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
