"use client";

import { useActionState, useState } from "react";
import { addQuestion, reviewApplications, saveEventSettings, saveTeamNotes, sendSchedule } from "./admin-actions";
import { Field, FormError, FormSuccess, SubmitButton, inputClass, checkboxClass, invalidProps, secondaryButtonClass } from "@/app/components/form";
import { APPLICATION_STATUS_LABEL, QUESTION_TYPES } from "@/lib/pitch";
import type { FormState } from "@/types/form-state";

const empty: FormState = { message: "" };

export interface SettingsValues {
  eventId: number;
  name: string;
  description: string;
  date: string;
  eventTime: string;
  location: string;
  isPublished: boolean;
  openDate: string;
  openTime: string;
  closeDate: string;
  closeTime: string;
  applicationIntro: string;
  schedule: string;
  deckDate: string;
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <fieldset className="hth-card p-6">
      <legend className="sr-only">{title}</legend>
      <h3 className="text-2xl text-gray-900" aria-hidden="true">{title}</h3>
      {note && <p className="mt-1 text-sm text-[#606060]">{note}</p>}
      <div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function SettingsForm({ values, locked }: { values: SettingsValues; locked: boolean }) {
  const [state, action] = useActionState(saveEventSettings, empty);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="eventId" value={values.eventId} />
      <fieldset disabled={locked} className="space-y-6 disabled:opacity-70">
        <Group title="The competition" note="What members see about the event.">
          <Field name="name" label="Name" required error={e.name} className="sm:col-span-2">
            <input id="name" name="name" defaultValue={values.name} required className={inputClass} {...invalidProps("name", e)} />
          </Field>
          <Field name="date" label="Date" error={e.date} hint="Leave blank if it isn't set yet.">
            <input id="date" name="date" type="date" defaultValue={values.date} className={inputClass} {...invalidProps("date", e)} />
          </Field>
          <Field name="eventTime" label="Time" hint="For example: 10:00 AM to 2:00 PM">
            <input id="eventTime" name="eventTime" defaultValue={values.eventTime} className={inputClass} />
          </Field>
          <Field name="location" label="Where" hint="Venue and address" className="sm:col-span-2">
            <input id="location" name="location" defaultValue={values.location} className={inputClass} />
          </Field>
          <Field name="description" label="About this competition" hint="Prizes, who should apply, anything people need to know." className="sm:col-span-2">
            <textarea id="description" name="description" rows={4} defaultValue={values.description} className={inputClass} />
          </Field>
        </Group>

        <Group title="Visibility and applications" note="All times are Eastern. Applications open and close by themselves on these dates.">
          <label className="flex items-start gap-3 text-sm text-gray-800 sm:col-span-2">
            <input type="checkbox" name="isPublished" defaultChecked={values.isPublished} className={`${checkboxClass} mt-0.5`} />
            <span><strong>Published.</strong> Members can see this competition. Until applications open, it shows as upcoming and nobody can apply.</span>
          </label>
          <Field name="openDate" label="Applications open" error={e.openDate} hint="Blank means applications stay closed.">
            <div className="flex gap-2">
              <input id="openDate" name="openDate" type="date" defaultValue={values.openDate} className={inputClass} {...invalidProps("openDate", e)} />
              <input name="openTime" type="time" aria-label="Opening time" defaultValue={values.openTime || "09:00"} className={`${inputClass} max-w-[9rem]`} />
            </div>
          </Field>
          <Field name="closeDate" label="Applications close" error={e.closeDate} hint="Blank means they stay open until you close them.">
            <div className="flex gap-2">
              <input id="closeDate" name="closeDate" type="date" defaultValue={values.closeDate} className={inputClass} {...invalidProps("closeDate", e)} />
              <input name="closeTime" type="time" aria-label="Closing time" defaultValue={values.closeTime || "23:59"} className={`${inputClass} max-w-[9rem]`} />
            </div>
          </Field>
          <Field name="applicationIntro" label="Message at the top of the application" hint="Instructions for applicants." className="sm:col-span-2">
            <textarea id="applicationIntro" name="applicationIntro" rows={3} defaultValue={values.applicationIntro} className={inputClass} />
          </Field>
        </Group>

        <Group title="For the people chosen to pitch" note="Used after you choose who is pitching.">
          <Field name="schedule" label="Schedule for the day" hint="Paste it here. It shows on their competition page, and you can email it from the Applications tab." className="sm:col-span-2">
            <textarea id="schedule" name="schedule" rows={8} defaultValue={values.schedule} className={inputClass} />
          </Field>
          <Field name="deckDate" label="Final pitch deck due" error={e.deckDate} hint="End of this day, Eastern. Usually a week before the competition.">
            <input id="deckDate" name="deckDate" type="date" defaultValue={values.deckDate} className={inputClass} {...invalidProps("deckDate", e)} />
          </Field>
        </Group>
      </fieldset>

      {locked ? (
        <p className="text-sm text-[#606060]">This competition is past, so its settings are view-only.</p>
      ) : (
        <div className="space-y-3">
          <FormError message={state.error} />
          <FormSuccess message={state.message && !state.error ? state.message : undefined} />
          <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
        </div>
      )}
    </form>
  );
}

export function AddQuestionForm({ eventId }: { eventId: number }) {
  const [state, action] = useActionState(addQuestion, empty);
  const [type, setType] = useState("short");
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} key={state.message} className="hth-card p-6" noValidate>
      <input type="hidden" name="eventId" value={eventId} />
      <h3 className="text-2xl text-gray-900">Add a question</h3>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Field name="label" label="Question" required error={e.label} className="sm:col-span-2">
          <input id="label" name="label" required placeholder="What was your business income last year?" className={inputClass} {...invalidProps("label", e)} />
        </Field>
        <Field name="type" label="Answer type" required>
          <select id="type" name="type" value={type} onChange={(ev) => setType(ev.target.value)} className={inputClass}>
            {QUESTION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        <Field name="help" label="Helper text" hint="A short note shown under the question.">
          <input id="help" name="help" className={inputClass} />
        </Field>
        {type === "choice" && (
          <Field name="options" label="Choices" required error={e.options} hint="One per line." className="sm:col-span-2">
            <textarea id="options" name="options" rows={4} className={inputClass} {...invalidProps("options", e)} />
          </Field>
        )}
        <label className="flex items-center gap-3 text-sm text-gray-800 sm:col-span-2">
          <input type="checkbox" name="required" defaultChecked className={checkboxClass} />
          Applicants must answer this
        </label>
        <div className="space-y-3 sm:col-span-2">
          <FormError message={state.error} />
          <FormSuccess message={state.message && !state.error ? state.message : undefined} />
          <SubmitButton pendingText="Adding…">Add question</SubmitButton>
        </div>
      </div>
    </form>
  );
}

export interface ReviewApplication {
  id: number;
  status: string;
  applicant: string;
  email: string;
  phone: string;
  businessName: string;
  submitted: string;
  business: { label: string; value: string }[];
  answers: { label: string; value: string }[];
  files: { id: number; label: string; fileName: string }[];
  teamNotes: string;
  reviewMeeting: string; // when their application review meeting is, if booked
  chosenNotified: string;
  scheduleSent: string;
  deck: { fileName: string; submitted: string } | null;
}

const STATUS_STYLE: Record<string, string> = {
  submitted: "bg-gray-200 text-gray-800",
  accepted: "bg-green-100 text-green-900",
  waitlisted: "bg-amber-100 text-amber-900",
  declined: "bg-[#f6e9e9] text-[#910000]",
};

function NotesForm({ app }: { app: ReviewApplication }) {
  const [state, action] = useActionState(saveTeamNotes, empty);
  return (
    <form action={action} className="rounded-xl bg-amber-50 p-4">
      <input type="hidden" name="applicationId" value={app.id} />
      <label htmlFor={`notes-${app.id}`} className="block text-lg font-semibold text-gray-900">Team notes</label>
      <p className="text-xs text-[#606060]">For notes from the review meeting or anything else. Only the team sees these. The applicant never does.</p>
      <p className="mt-2 text-sm text-gray-900"><span className="font-semibold">Application review meeting:</span> {app.reviewMeeting || "not booked yet"}</p>
      <textarea id={`notes-${app.id}`} name="teamNotes" rows={6} defaultValue={app.teamNotes} className={`${inputClass} mt-2`} />
      <div className="mt-2 flex items-center gap-3">
        <SubmitButton pendingText="Saving…" className={secondaryButtonClass}>Save notes</SubmitButton>
        {state.message && !state.error && <span role="status" className="text-sm text-green-800">{state.message}</span>}
        {state.error && <span role="alert" className="text-sm text-red-700">{state.error}</span>}
      </div>
    </form>
  );
}

function Facts({ items }: { items: { label: string; value: string }[] }) {
  if (items.length === 0) return <p className="text-sm text-[#606060]">Nothing here.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs font-semibold uppercase tracking-wider text-[#606060]">{i.label}</dt>
          <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm text-gray-900">{i.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ApplicationsReview({ eventId, applications, hasSchedule, locked }: { eventId: number; applications: ReviewApplication[]; hasSchedule: boolean; locked: boolean }) {
  const [state, action] = useActionState(reviewApplications, empty);
  const [scheduleState, scheduleAction] = useActionState(sendSchedule, empty);
  const [picked, setPicked] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [filter, setFilter] = useState("all");
  const shown = applications.filter((a) => filter === "all" || a.status === filter);
  const chosenCount = applications.filter((a) => a.status === "accepted").length;
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const allShownPicked = shown.length > 0 && shown.every((a) => picked.includes(a.id));

  if (applications.length === 0) {
    return <div className="hth-card p-8 text-center text-[#606060]">No applications yet. They will show here as members apply.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter applications">
        {["all", "submitted", "accepted", "waitlisted", "declined"].map((f) => {
          const n = f === "all" ? applications.length : applications.filter((a) => a.status === f).length;
          return (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === f ? "bg-[#910000] text-white" : "bg-white text-gray-800 border border-gray-300 hover:border-[#910000]"}`}>
              {f === "all" ? "All" : APPLICATION_STATUS_LABEL[f]} ({n})
            </button>
          );
        })}
      </div>

      <form action={action} className="space-y-4">
        <input type="hidden" name="eventId" value={eventId} />
        {picked.map((id) => <input key={id} type="hidden" name="applicationId" value={id} />)}

        {!locked && (
          <div className="hth-card sticky top-2 z-10 flex flex-wrap items-center gap-3 p-4">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <input type="checkbox" className={checkboxClass} checked={allShownPicked}
                onChange={() => setPicked(allShownPicked ? picked.filter((id) => !shown.some((a) => a.id === id)) : [...new Set([...picked, ...shown.map((a) => a.id)])])} />
              {picked.length} selected
            </label>
            <button type="submit" name="do" value="choose" disabled={picked.length === 0}
              className="rounded-lg bg-[#910000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7a0000] disabled:opacity-50">
              Choose to pitch and email them
            </button>
            <button type="submit" name="do" value="waitlist" disabled={picked.length === 0} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-50">Waitlist</button>
            <button type="submit" name="do" value="decline" disabled={picked.length === 0} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-50">Decline</button>
            <button type="submit" name="do" value="reset" disabled={picked.length === 0} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-50">Back to New</button>
            <p className="basis-full text-xs text-[#606060]">Choosing emails each person once to say they have been chosen to pitch. Waitlist, Decline and Back to New do not send anything.</p>
          </div>
        )}
        <FormError message={state.error} />
        <FormSuccess message={state.message && !state.error ? state.message : undefined} />
      </form>

      <ul className="space-y-3">
        {shown.map((app) => (
          <li key={app.id} className="hth-card overflow-hidden">
            <div className="flex items-start gap-3 p-4">
              {!locked && (
                <input type="checkbox" aria-label={`Select ${app.businessName}`} className={`${checkboxClass} mt-1.5`} checked={picked.includes(app.id)} onChange={() => toggle(app.id)} />
              )}
              <button type="button" onClick={() => setOpen(open === app.id ? null : app.id)} aria-expanded={open === app.id} className="min-w-0 flex-1 text-left">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold text-gray-900">{app.businessName}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[app.status] ?? STATUS_STYLE.submitted}`}>{APPLICATION_STATUS_LABEL[app.status] ?? app.status}</span>
                  {app.deck && <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-900">Final deck in</span>}
                  {app.reviewMeeting && <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900">Review meeting {app.reviewMeeting}</span>}
                  {app.teamNotes && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Has notes</span>}
                </span>
                <span className="mt-0.5 block text-sm text-[#606060]">{app.applicant} · applied {app.submitted}</span>
              </button>
              <button type="button" onClick={() => setOpen(open === app.id ? null : app.id)} className="shrink-0 py-1 text-sm font-semibold text-[#910000] hover:underline">
                {open === app.id ? "Close" : "Review"}
              </button>
            </div>

            {open === app.id && (
              <div className="space-y-6 border-t border-gray-200 p-5">
                <NotesForm app={app} />
                <section>
                  <h4 className="mb-3 text-xl text-gray-900">Applicant</h4>
                  <Facts items={[{ label: "Name", value: app.applicant }, { label: "Email", value: app.email }, { label: "Phone", value: app.phone }]} />
                </section>
                <section>
                  <h4 className="mb-1 text-xl text-gray-900">Business</h4>
                  <p className="mb-3 text-xs text-[#606060]">From their business profile in the portal.</p>
                  <Facts items={app.business} />
                </section>
                <section>
                  <h4 className="mb-3 text-xl text-gray-900">Answers</h4>
                  <Facts items={app.answers} />
                </section>
                {app.files.length > 0 && (
                  <section>
                    <h4 className="mb-3 text-xl text-gray-900">Documents</h4>
                    <ul className="space-y-2">
                      {app.files.map((f) => (
                        <li key={f.id} className="text-sm">
                          <span className="text-[#606060]">{f.label}: </span>
                          <a href={`/api/pitch/files/${f.id}`} className="font-semibold text-[#910000] hover:underline">{f.fileName}</a>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {app.status === "accepted" && (
                  <section>
                    <h4 className="mb-3 text-xl text-gray-900">Chosen to pitch</h4>
                    <Facts items={[
                      { label: "Told they were chosen", value: app.chosenNotified || "Not emailed yet" },
                      { label: "Schedule emailed", value: app.scheduleSent || "Not yet" },
                    ]} />
                    <p className="mt-3 text-sm">
                      <span className="text-[#606060]">Final pitch deck: </span>
                      {app.deck ? <a href={`/api/pitch/files/${app.id}?deck=1`} className="font-semibold text-[#910000] hover:underline">{app.deck.fileName}</a> : "Not submitted yet"}
                      {app.deck && <span className="text-[#606060]"> · submitted {app.deck.submitted}</span>}
                    </p>
                  </section>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {!locked && (
        <form action={scheduleAction} className="hth-card p-6">
          <input type="hidden" name="eventId" value={eventId} />
          <h3 className="text-2xl text-gray-900">Email the schedule</h3>
          <p className="mt-1 text-sm text-[#606060]">
            Sends the schedule from the Settings tab to the {chosenCount} {chosenCount === 1 ? "person" : "people"} chosen to pitch.
            {!hasSchedule && " There is no schedule saved yet."}
          </p>
          <div className="mt-4 space-y-3">
            <FormError message={scheduleState.error} />
            <FormSuccess message={scheduleState.message && !scheduleState.error ? scheduleState.message : undefined} />
            <SubmitButton pendingText="Sending…" className={secondaryButtonClass}>Email the schedule to everyone chosen</SubmitButton>
          </div>
        </form>
      )}
    </div>
  );
}

/** A submit button that asks first. For actions that can't be undone. */
export function ConfirmSubmit({ question, className, children, name, value }: { question: string; className?: string; children: React.ReactNode; name?: string; value?: string }) {
  return (
    <button type="submit" name={name} value={value} className={className} onClick={(e) => { if (!window.confirm(question)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
