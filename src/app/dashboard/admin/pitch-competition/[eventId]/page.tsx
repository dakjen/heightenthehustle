import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPitchEventDetail } from "../server-actions";
import { changeQuestion, removePhoto, setEventState } from "../admin-actions";
import { AddQuestionForm, ApplicationsReview, ConfirmSubmit, SettingsForm, type ReviewApplication } from "../CommandCenterClient";
import {
  PHASE_HELP, PHASE_LABEL, QUESTION_TYPES, dateTime, dateToEastern, daysUntil, eventDate, eventTitle, pitchPhase, type PitchPhase,
} from "@/lib/pitch";
import { applicationsFor, budgetFor, photosFor, questionsFor, settingsFor } from "@/lib/pitch-data";
import type { PitchBudgetItem } from "@/db/schema";
import { changeBudgetItem } from "../budget-actions";
import { BudgetItemForm } from "../BudgetClient";
import { reviewMeetingsFor } from "@/lib/calls";

export const dynamic = "force-dynamic";

const th = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-[#606060]";
const td = "px-4 py-3 align-top text-sm text-gray-900 break-words";
const TABS = [
  { key: "overview", label: "Overview" },
  { key: "settings", label: "Settings" },
  { key: "form", label: "Application form" },
  { key: "applications", label: "Applications" },
  { key: "results", label: "People and results" },
  { key: "budget", label: "Budget" },
  { key: "prizes", label: "Prizes" },
  { key: "documents", label: "Documents" },
  { key: "photos", label: "Photos" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const PHASE_STYLE: Record<PitchPhase, string> = {
  draft: "bg-gray-200 text-gray-800",
  upcoming: "bg-amber-100 text-amber-900",
  open: "bg-green-100 text-green-900",
  closed: "bg-gray-800 text-white",
  past: "bg-gray-200 text-gray-700",
};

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

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 === 0 ? 0 : 2 });

/** One list in the Budget or Prizes tab: sponsorships, expenses or prizes. */
function BudgetTable({ items, nameLabel, settled, unsettled, empty }: { items: PitchBudgetItem[]; nameLabel: string; settled: string; unsettled: string; empty: string }) {
  if (items.length === 0) return <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full">
        <thead className="bg-[#f6f6f6]">
          <tr><th className={th}>{nameLabel}</th><th className={`${th} text-right`}>Amount</th><th className={th}>Check off</th><th className={th}>Link and notes</th><th className={th}><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {items.map((i) => (
            <tr key={i.id}>
              <td className={`${td} font-semibold`}>{i.name}</td>
              <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{money(i.amountCents)}</td>
              <td className={td}>
                {/* A box to check off: received, paid or given out. Click again to undo. */}
                <form action={changeBudgetItem}>
                  <input type="hidden" name="itemId" value={i.id} />
                  <button type="submit" name="do" value="toggle" role="checkbox" aria-checked={i.isSettled} aria-label={`${i.name}: ${settled}`} className="group flex items-center gap-2 whitespace-nowrap py-1 text-sm">
                    <span aria-hidden="true" className={`flex h-6 w-6 items-center justify-center rounded border-2 text-base font-bold leading-none ${i.isSettled ? "border-green-700 bg-green-700 text-white" : "border-gray-400 bg-white text-transparent group-hover:border-[#910000]"}`}>✓</span>
                    <span className={i.isSettled ? "font-semibold text-green-900" : "text-[#4b4b4b]"}>{i.isSettled ? settled : unsettled}</span>
                  </button>
                </form>
              </td>
              <td className={`${td} max-w-xs`}>
                {i.linkUrl && <a href={i.linkUrl} target="_blank" rel="noopener noreferrer" className="block break-all font-semibold text-[#910000] underline">{i.linkUrl.replace(/^https?:\/\//i, "").slice(0, 60)}</a>}
                {i.notes && <p className="whitespace-pre-wrap text-[#4b4b4b]">{i.notes}</p>}
                {!i.linkUrl && !i.notes && <span className="text-[#606060]">—</span>}
              </td>
              <td className={td}>
                <form action={changeBudgetItem} className="flex flex-wrap justify-end gap-x-4 gap-y-1">
                  <input type="hidden" name="itemId" value={i.id} />
                  <ConfirmSubmit name="do" value="remove" question={`Remove "${i.name}"?`} className="py-1 text-sm text-[#606060] underline hover:text-[#910000]">Remove</ConfirmSubmit>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StateButton({ eventId, action, children, primary }: { eventId: number; action: string; children: React.ReactNode; primary?: boolean }) {
  return (
    <form action={setEventState}>
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="do" value={action} />
      <button type="submit" className={primary
        ? "rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000]"
        : "rounded-lg border-2 border-gray-300 px-5 py-2.5 font-semibold text-gray-800 hover:border-[#910000] hover:text-[#910000]"}>
        {children}
      </button>
    </form>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const STATUS_LABEL: Record<string, string> = { winner: "Chosen", participating: "Participating", assigned: "Assigned" };

export default async function PitchEventPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const id = Number(eventId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const detail = await getPitchEventDetail(id);
  if (!detail) notFound();
  const { event, isPast, winners, people, submissions, businesses } = detail;
  const [settings, questions, applications, photos, reviewMeetings, budget] = await Promise.all([settingsFor(id), questionsFor(id), applicationsFor(id), photosFor(id), reviewMeetingsFor(id), budgetFor(id)]);
  const sponsorships = budget.filter((b) => b.kind === "sponsorship");
  const expenses = budget.filter((b) => b.kind === "expense");
  const prizes = budget.filter((b) => b.kind === "prize");
  const documents = budget.filter((b) => b.kind === "document");
  const sum = (items: PitchBudgetItem[], settledOnly = false) => items.filter((i) => !settledOnly || i.isSettled).reduce((t, i) => t + i.amountCents, 0);
  const phase = pitchPhase(event, settings);
  const requested = (await searchParams).tab;
  const tab: TabKey = TABS.some((t) => t.key === requested) ? (requested as TabKey) : "overview";
  const chosen = businesses.filter((b) => b.status === "winner");
  const accepted = applications.filter((a) => a.status === "accepted");
  const decksIn = accepted.filter((a) => a.deckSubmittedAt).length;
  const base = `/dashboard/admin/pitch-competition/${id}`;
  const questionLabel = new Map(questions.map((q) => [String(q.id), q.label]));

  const review: ReviewApplication[] = applications.map((a) => ({
    id: a.id,
    status: a.status,
    applicant: a.user.name,
    email: a.user.email,
    phone: a.user.phone ?? "",
    businessName: a.businessName,
    submitted: eventDate(a.submittedAt),
    business: a.business
      ? [
          { label: "Business", value: a.business.businessName },
          { label: "Owner", value: a.business.ownerName },
          { label: "Industry", value: a.business.businessIndustry },
          { label: "Type", value: a.business.businessType },
          { label: "Location", value: [a.business.city, a.business.state].filter(Boolean).join(", ") },
          { label: "Website", value: a.business.website ?? "" },
          { label: "Phone", value: a.business.phone ?? "" },
          { label: "Description", value: a.business.businessDescription ?? "" },
        ]
      : [{ label: "Business", value: `${a.businessName} (no business profile in the portal yet)` }],
    answers: [
      ...questions.filter((q) => q.type !== "file").map((q) => ({ label: q.label, value: a.answers[String(q.id)] ?? "" })),
      // Answers to questions that were later removed from the form.
      ...Object.entries(a.answers).filter(([qid]) => !questionLabel.has(qid)).map(([, value]) => ({ label: "Removed question", value })),
    ],
    files: a.files.map((f) => ({ id: f.id, label: f.label, fileName: f.fileName })),
    teamNotes: a.teamNotes ?? "",
    reviewMeeting: reviewMeetings.get(a.userId) ?? "",
    chosenNotified: a.chosenNotifiedAt ? dateTime(a.chosenNotifiedAt) : "",
    scheduleSent: a.scheduleSentAt ? dateTime(a.scheduleSentAt) : "",
    deck: a.deckSubmittedAt ? { fileName: a.deckFileName ?? "Pitch deck", submitted: dateTime(a.deckSubmittedAt) } : null,
  }));

  const open = dateToEastern(settings?.applicationsOpenAt ?? null);
  const close = dateToEastern(settings?.applicationsCloseAt ?? null);

  return (
    <div className="space-y-8 p-6">
      <Link href="/dashboard/admin/pitch-competition" className="inline-block py-1 text-sm font-semibold text-[#910000] hover:underline">← All pitch competitions</Link>

      <header>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${PHASE_STYLE[phase]}`}>{PHASE_LABEL[phase]}</span>
          <span className="text-sm text-[#606060]">{isPast ? "View only" : PHASE_HELP[phase]}</span>
        </div>
        <h1 className="mt-3 text-5xl leading-none text-gray-900">{eventTitle(event.name)}</h1>
        <p className="mt-3 text-lg text-gray-800">
          {[eventDate(event.startDate), settings?.eventTime, !isPast && event.startDate ? (daysUntil(event.startDate) === 0 ? "today" : `in ${daysUntil(event.startDate)} days`) : null].filter(Boolean).join(" · ")}
        </p>
        {settings?.location && <p className="mt-1 text-gray-800">{settings.location}</p>}
        {event.description && <p className="mt-1 whitespace-pre-wrap text-[#606060]">{event.description}</p>}
      </header>

      <nav aria-label="Competition sections" className="flex gap-1 overflow-x-auto border-b border-gray-300">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "overview" ? base : `${base}?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}
            className={`whitespace-nowrap border-b-4 px-4 py-3 text-sm font-semibold ${tab === t.key ? "border-[#910000] text-[#910000]" : "border-transparent text-gray-700 hover:text-[#910000]"}`}>
            {t.label}
            {t.key === "applications" && applications.length > 0 && ` (${applications.length})`}
            {t.key === "photos" && photos.length > 0 && ` (${photos.length})`}
          </Link>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="space-y-8">
          <section aria-label="Numbers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Applications", value: applications.length, note: `${applications.filter((a) => a.status === "submitted").length} to review` },
              { label: "Chosen to pitch", value: accepted.length, note: `${applications.filter((a) => a.status === "waitlisted").length} waitlisted` },
              { label: "Final decks in", value: `${decksIn}/${accepted.length}`, note: settings?.deckDueAt ? `due ${eventDate(settings.deckDueAt)}` : "no due date set" },
              { label: "Photos", value: photos.length, note: "uploaded by members" },
            ].map((s) => (
              <div key={s.label} className="hth-card p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#606060]">{s.label}</p>
                <p className="mt-2 font-[family-name:var(--font-bebas-neue)] text-5xl leading-none text-gray-900">{s.value}</p>
                <p className="mt-2 text-sm text-[#606060]">{s.note}</p>
              </div>
            ))}
          </section>

          {!isPast && (
            <section className="hth-card p-6">
              <h2 className="text-2xl text-gray-900">Status: {PHASE_LABEL[phase]}</h2>
              <p className="mt-1 text-[#606060]">{PHASE_HELP[phase]}</p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-[#606060]">Applications open</dt><dd className="font-semibold text-gray-900">{settings?.applicationsOpenAt ? dateTime(settings.applicationsOpenAt) : "No date set"}</dd></div>
                <div><dt className="text-[#606060]">Applications close</dt><dd className="font-semibold text-gray-900">{settings?.applicationsCloseAt ? dateTime(settings.applicationsCloseAt) : "No date set"}</dd></div>
              </dl>
              <div className="mt-5 flex flex-wrap gap-3">
                {phase === "draft" && <StateButton eventId={id} action="publish" primary>Publish as upcoming</StateButton>}
                {(phase === "draft" || phase === "upcoming" || phase === "closed") && <StateButton eventId={id} action="open" primary={phase !== "draft"}>{phase === "closed" ? "Reopen applications now" : "Open applications now"}</StateButton>}
                {phase === "open" && <StateButton eventId={id} action="close" primary>Close applications now</StateButton>}
                {phase !== "draft" && <StateButton eventId={id} action="unpublish">Hide from members</StateButton>}
                <Link href={`${base}?tab=settings`} className="rounded-lg border-2 border-gray-300 px-5 py-2.5 font-semibold text-gray-800 hover:border-[#910000] hover:text-[#910000]">Set dates in Settings</Link>
              </div>
              {questions.length === 0 && phase !== "past" && (
                <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  The application form has no questions yet. <Link href={`${base}?tab=form`} className="font-semibold underline">Add questions</Link> before opening applications.
                </p>
              )}
            </section>
          )}

          <section className="hth-card p-6">
            <h2 className="text-2xl text-gray-900">How this works</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-gray-800">
              <li><strong>Settings:</strong> fill in the date, time, place and the application dates.</li>
              <li><strong>Application form:</strong> add the questions applicants answer. Their business details come from their profile.</li>
              <li><strong>Publish:</strong> members see it as upcoming. On the opening date, &ldquo;Apply now&rdquo; appears for them.</li>
              <li><strong>Applications:</strong> after closing, review each one, add team notes, tick the people you want and choose them to pitch. They get an email.</li>
              <li><strong>Schedule and decks:</strong> paste the schedule in Settings and email it. Chosen people upload one final pitch deck.</li>
              <li><strong>After the day:</strong> members who took part can upload photos.</li>
            </ol>
          </section>
        </div>
      )}

      {tab === "settings" && (
        <SettingsForm locked={isPast} values={{
          eventId: id,
          name: event.name,
          description: event.description ?? "",
          date: dateToEastern(event.startDate).date,
          eventTime: settings?.eventTime ?? "",
          location: settings?.location ?? "",
          isPublished: settings?.isPublished ?? false,
          openDate: open.date, openTime: open.time,
          closeDate: close.date, closeTime: close.time,
          applicationIntro: settings?.applicationIntro ?? "",
          schedule: settings?.schedule ?? "",
          deckDate: dateToEastern(settings?.deckDueAt ?? null).date,
        }} />
      )}

      {tab === "form" && (
        <div className="space-y-6">
          <section className="hth-card p-6">
            <h2 className="text-2xl text-gray-900">What applicants are asked</h2>
            <p className="mt-1 text-sm text-[#606060]">
              Applicants are not asked for their business name, industry, address or contact details again. Those come from their business profile and show beside their answers.
            </p>
            {questions.length === 0 ? (
              <p className="mt-5 rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">No questions yet. Add the first one below.</p>
            ) : (
              <ol className="mt-5 divide-y divide-gray-200 border-y border-gray-200">
                {questions.map((q, i) => (
                  <li key={q.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900">{i + 1}. {q.label}{q.required && <span className="text-[#910000]"> *</span>}</p>
                      <p className="text-sm text-[#606060]">
                        {QUESTION_TYPES.find((t) => t.value === q.type)?.label ?? q.type}
                        {q.type === "choice" && q.options?.length ? `: ${q.options.join(", ")}` : ""}
                        {q.required ? "" : " · optional"}
                      </p>
                      {q.help && <p className="text-sm text-[#606060]">{q.help}</p>}
                    </div>
                    {!isPast && (
                      <form action={changeQuestion} className="flex shrink-0 flex-wrap gap-2">
                        <input type="hidden" name="questionId" value={q.id} />
                        <button name="do" value="up" disabled={i === 0} aria-label={`Move question ${i + 1} up`} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-40">↑</button>
                        <button name="do" value="down" disabled={i === questions.length - 1} aria-label={`Move question ${i + 1} down`} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-40">↓</button>
                        <button name="do" value="required" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-100">{q.required ? "Make optional" : "Make required"}</button>
                        <ConfirmSubmit name="do" value="delete" question="Remove this question from the application form?" className="rounded-lg border border-[#910000] px-3 py-1.5 text-sm font-semibold text-[#910000] hover:bg-[#f6e9e9]">Remove</ConfirmSubmit>
                      </form>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {applications.length > 0 && <p className="mt-4 text-sm text-amber-900">{applications.length} {applications.length === 1 ? "person has" : "people have"} already applied. Removing a question keeps their answer but labels it &ldquo;Removed question&rdquo;.</p>}
          </section>
          {!isPast && <AddQuestionForm eventId={id} />}
        </div>
      )}

      {tab === "applications" && <ApplicationsReview eventId={id} applications={review} hasSchedule={Boolean(settings?.schedule?.trim())} locked={isPast} />}

      {tab === "results" && (
        <div className="space-y-8">
          <Panel title="Winners" count={winners.length + chosen.length} empty="No winners have been recorded for this competition yet.">
            <table className="w-full">
              <thead className="bg-gray-50"><tr><th scope="col" className={th}>Place</th><th scope="col" className={th}>Business</th><th scope="col" className={th}>Owner</th></tr></thead>
              <tbody className="divide-y divide-gray-200">
                {winners.map((w) => (
                  <tr key={`w${w.id}`}>
                    <td className={`${td} whitespace-nowrap font-semibold text-[#910000]`}>{ordinal(w.place)} place</td>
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

          <Panel title="Chosen to pitch" count={accepted.length} empty="Nobody has been chosen to pitch yet. Choose them on the Applications tab.">
            <table className="w-full">
              <thead className="bg-gray-50"><tr><th scope="col" className={th}>Business</th><th scope="col" className={th}>Applicant</th><th scope="col" className={th}>Email</th><th scope="col" className={th}>Final deck</th></tr></thead>
              <tbody className="divide-y divide-gray-200">
                {accepted.map((a) => (
                  <tr key={a.id}>
                    <td className={`${td} font-semibold`}>{a.businessName}</td>
                    <td className={td}>{a.user.name}</td>
                    <td className={td}>{a.user.email}</td>
                    <td className={td}>{a.deckSubmittedAt ? <a href={`/api/pitch/files/${a.id}?deck=1`} className="font-semibold text-[#910000] hover:underline">{a.deckFileName ?? "Download"}</a> : <span className="text-[#606060]">Not in yet</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="Members linked from their account request" count={people.length} empty="No members named this competition on their account request or intake form.">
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

          {submissions.length > 0 && (
            <Panel title="Earlier pitch submissions" count={submissions.length} empty="">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr><th scope="col" className={th}>Project</th><th scope="col" className={th}>Submitted by</th><th scope="col" className={th}>Location</th><th scope="col" className={th}>Date</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {submissions.map((s) => (
                    <tr key={s.id}>
                      <td className={`${td} font-semibold`}><Link href={`/dashboard/admin/pitch-competition/projects/${s.id}`} className="text-[#910000] hover:underline">{s.projectName}</Link></td>
                      <td className={td}>{s.user.name}</td>
                      <td className={td}>{s.projectLocation}</td>
                      <td className={td}>{eventDate(s.submittedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}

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
      )}

      {tab === "budget" && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Sponsorships", value: money(sum(sponsorships)), note: `${money(sum(sponsorships, true))} received so far` },
              { label: "Expenses", value: money(sum(expenses)), note: `${money(sum(expenses, true))} paid so far` },
              { label: "Prizes", value: money(sum(prizes)), note: "from the Prizes tab" },
              { label: sum(sponsorships) - sum(expenses) - sum(prizes) < 0 ? "Short by" : "Left over", value: money(Math.abs(sum(sponsorships) - sum(expenses) - sum(prizes))), note: "sponsorships minus expenses and prizes" },
            ].map((s) => (
              <div key={s.label} className="hth-card p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#606060]">{s.label}</p>
                <p className="mt-1 text-3xl text-gray-900">{s.value}</p>
                <p className="mt-1 text-sm text-[#606060]">{s.note}</p>
              </div>
            ))}
          </div>
          <section className="hth-card space-y-4 p-6">
            <div>
              <h2 className="text-2xl text-gray-900">Sponsorships</h2>
              <p className="mt-1 text-sm text-[#606060]">Money coming in. Only the team sees this tab.</p>
            </div>
            <BudgetTable items={sponsorships} nameLabel="Sponsor" settled="Received" unsettled="Pledged" empty="No sponsorships yet." />
            <BudgetItemForm eventId={id} kind="sponsorship" />
          </section>
          <section className="hth-card space-y-4 p-6">
            <div>
              <h2 className="text-2xl text-gray-900">Expenses</h2>
              <p className="mt-1 text-sm text-[#606060]">Money going out: venue, food, printing and so on. Prizes have their own tab.</p>
            </div>
            <BudgetTable items={expenses} nameLabel="For" settled="Paid" unsettled="Planned" empty="No expenses yet." />
            <BudgetItemForm eventId={id} kind="expense" />
          </section>
        </div>
      )}

      {tab === "prizes" && (
        <section className="hth-card space-y-4 p-6">
          <div>
            <h2 className="text-2xl text-gray-900">Prizes</h2>
            <p className="mt-1 text-sm text-[#606060]">What the winners get. Total: <strong className="text-gray-900">{money(sum(prizes))}</strong>, {money(sum(prizes, true))} given out so far. Check each one off when it has been given out. Prizes count in the Budget tab. Only the team sees this.</p>
          </div>
          <BudgetTable items={prizes} nameLabel="Prize" settled="Given out" unsettled="Not given out yet" empty="No prizes yet." />
          <BudgetItemForm eventId={id} kind="prize" />
        </section>
      )}

      {tab === "documents" && (
        <section className="hth-card space-y-4 p-6">
          <div>
            <h2 className="text-2xl text-gray-900">Documents</h2>
            <p className="mt-1 text-sm text-[#606060]">Links to this competition&apos;s files and folders in Box or anywhere else: pitch decks, sponsor files, run of show. The files stay where they are. Only the team sees this.</p>
          </div>
          {documents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">No document links yet.</p>
          ) : (
            <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
              {documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4">
                  <div className="min-w-0">
                    <a href={d.linkUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="text-lg font-semibold text-[#910000] underline">{d.name}</a>
                    <p className="break-all text-xs text-[#606060]">{(d.linkUrl ?? "").replace(/^https?:\/\//i, "").slice(0, 80)}</p>
                    {d.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-[#4b4b4b]">{d.notes}</p>}
                  </div>
                  <form action={changeBudgetItem}>
                    <input type="hidden" name="itemId" value={d.id} />
                    <ConfirmSubmit name="do" value="remove" question={`Remove the link "${d.name}"? The file itself is not deleted.`} className="py-1 text-sm text-[#606060] underline hover:text-[#910000]">Remove</ConfirmSubmit>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <BudgetItemForm eventId={id} kind="document" />
        </section>
      )}

      {tab === "photos" && (
        <section className="hth-card p-6">
          <h2 className="text-2xl text-gray-900">Photos from members</h2>
          <p className="mt-1 text-sm text-[#606060]">People who took part can upload photos from the day of the competition onward.</p>
          {photos.length === 0 ? (
            <p className="mt-5 rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-[#606060]">No photos yet.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {photos.map((p) => (
                <li key={p.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-square bg-gray-100">
                    <Image src={p.url} alt={`Photo uploaded by ${p.user.name}`} fill sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw" className="object-cover" />
                  </a>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#606060]">
                    <span className="truncate">{p.user.name}</span>
                    <form action={removePhoto}>
                      <input type="hidden" name="photoId" value={p.id} />
                      <ConfirmSubmit question="Delete this photo for good? This can't be undone." className="py-1 font-semibold text-[#910000] hover:underline">Remove</ConfirmSubmit>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
