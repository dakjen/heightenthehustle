"use client";

import { useActionState, useState } from "react";
import { Field, FormError, FormSuccess, SubmitButton, inputClass, secondaryButtonClass } from "@/app/components/form";
import type { MeetingRow } from "@/lib/meetings";
import type { FormState } from "@/types/form-state";
import { cancelMeeting, requestMeeting, scheduleMeeting } from "./actions";

const empty: FormState = { message: "" };
const LENGTHS = [15, 30, 45, 60, 90];

const STATUS: Record<string, { label: string; style: string }> = {
  requested: { label: "Waiting for a time", style: "bg-amber-100 text-amber-900" },
  scheduled: { label: "Scheduled", style: "bg-green-100 text-green-900" },
  cancelled: { label: "Cancelled", style: "bg-gray-200 text-gray-700" },
  past: { label: "Done", style: "bg-gray-200 text-gray-700" },
};
const statusOf = (m: MeetingRow) => STATUS[m.status === "scheduled" && m.isPast ? "past" : m.status] ?? STATUS.cancelled;

function Where({ location }: { location: string }) {
  return /^https?:\/\/\S+$/i.test(location)
    ? <a href={location} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-[#910000] underline">{location}</a>
    : <span>{location}</span>;
}

function Facts({ m, team }: { m: MeetingRow; team: boolean }) {
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
      {m.when && (<><dt className="font-semibold text-[#4b4b4b]">When</dt><dd className="text-gray-900">{m.when} ({m.durationMin} minutes)</dd></>)}
      {m.location && m.status !== "cancelled" && (<><dt className="font-semibold text-[#4b4b4b]">Where</dt><dd className="text-gray-900"><Where location={m.location} /></dd></>)}
      {m.hostName && (<><dt className="font-semibold text-[#4b4b4b]">With</dt><dd className="text-gray-900">{m.hostName}</dd></>)}
      {team && (<><dt className="font-semibold text-[#4b4b4b]">Member</dt><dd className="text-gray-900">{m.memberName}{m.memberBusiness ? `, ${m.memberBusiness}` : ""} · <a href={`mailto:${m.memberEmail}`} className="underline">{m.memberEmail}</a></dd></>)}
      {m.preferredTimes && (<><dt className="font-semibold text-[#4b4b4b]">{team ? "They're free" : "You're free"}</dt><dd className="whitespace-pre-wrap text-gray-900">{m.preferredTimes}</dd></>)}
      {m.details && (<><dt className="font-semibold text-[#4b4b4b]">Details</dt><dd className="whitespace-pre-wrap text-gray-900">{m.details}</dd></>)}
      {team && m.teamNote && (<><dt className="font-semibold text-[#4b4b4b]">Team note</dt><dd className="whitespace-pre-wrap text-gray-900">{m.teamNote}</dd></>)}
    </dl>
  );
}

function CancelButton({ id, label }: { id: number; label: string }) {
  const [state, action, pending] = useActionState(cancelMeeting, empty);
  const [sure, setSure] = useState(false);
  if (state.message && !state.error) return <p role="status" className="text-sm font-semibold text-gray-700">{state.message}</p>;
  if (!sure) return <button type="button" onClick={() => setSure(true)} className="text-sm font-semibold text-[#606060] underline hover:text-[#910000]">{label}</button>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3 text-sm">
      <input type="hidden" name="meetingId" value={id} />
      <button type="submit" disabled={pending} className="font-semibold text-[#910000] underline">{pending ? "Cancelling…" : "Yes, cancel it"}</button>
      <button type="button" onClick={() => setSure(false)} className="text-[#606060] underline">Keep it</button>
      {state.error && <span role="alert" className="text-[#910000]">{state.error}</span>}
    </form>
  );
}

// ---------- Members ----------

export function RequestMeetingForm() {
  const [state, action] = useActionState(requestMeeting, empty);
  const e = state.fieldErrors ?? {};
  const done = Boolean(state.message && !state.error);
  return (
    <form action={action} key={done ? state.message : "form"} className="space-y-5" noValidate>
      <Field name="topic" label="What is it about?" required error={e.topic}>
        <input id="topic" name="topic" required maxLength={140} placeholder="e.g. Pricing my catering packages" className={inputClass} aria-invalid={e.topic ? true : undefined} />
      </Field>
      <Field name="preferredTimes" label="When are you free?" required error={e.preferredTimes} hint="Give us a few options, e.g. Tuesday or Thursday after 2pm.">
        <textarea id="preferredTimes" name="preferredTimes" rows={2} required maxLength={500} className={inputClass} aria-invalid={e.preferredTimes ? true : undefined} />
      </Field>
      <Field name="details" label="Anything we should know first?">
        <textarea id="details" name="details" rows={3} className={inputClass} />
      </Field>
      <FormError message={state.error} />
      <FormSuccess message={done ? state.message : undefined} />
      <SubmitButton pendingText="Sending…">Ask for a meeting</SubmitButton>
    </form>
  );
}

export function MemberMeetingList({ meetings, empty: emptyText }: { meetings: MeetingRow[]; empty: string }) {
  if (meetings.length === 0) return emptyText ? <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">{emptyText}</p> : null;
  return (
    <ul className="space-y-3">
      {meetings.map((m) => {
        const s = statusOf(m);
        const open = m.status === "requested" || (m.status === "scheduled" && !m.isPast);
        return (
          <li key={m.id} className={`hth-card p-5 ${open ? "" : "opacity-70"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-2xl leading-none text-gray-900">{m.topic}</h3>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.style}`}>{s.label}</span>
            </div>
            <Facts m={m} team={false} />
            {open && <div className="mt-4 border-t border-gray-200 pt-3"><CancelButton id={m.id} label={m.status === "requested" ? "Cancel this request" : "I can't make it, cancel"} /></div>}
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Team ----------

/** Set the time. With `meeting` it schedules or moves that one; with `members` it makes a new meeting. */
export function ScheduleForm({ meeting, members }: { meeting?: MeetingRow; members?: { id: number; label: string }[] }) {
  const [state, action] = useActionState(scheduleMeeting, empty);
  const e = state.fieldErrors ?? {};
  const k = meeting ? `m${meeting.id}` : "new";
  const done = Boolean(state.message && !state.error);
  return (
    <form action={action} key={!meeting && done ? state.message : "form"} className="space-y-5" noValidate>
      {meeting && <input type="hidden" name="meetingId" value={meeting.id} />}
      <div className="grid gap-5 sm:grid-cols-2">
        {!meeting && (
          <>
            <Field name={`memberId-${k}`} label="Member" required error={e.memberId}>
              <select id={`memberId-${k}`} name="memberId" required defaultValue="" className={inputClass} aria-invalid={e.memberId ? true : undefined}>
                <option value="">Choose a member…</option>
                {(members ?? []).map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
            </Field>
            <Field name={`topic-${k}`} label="What is it about?" required error={e.topic}>
              <input id={`topic-${k}`} name="topic" required maxLength={140} className={inputClass} aria-invalid={e.topic ? true : undefined} />
            </Field>
          </>
        )}
        <Field name={`date-${k}`} label="Date" required error={e.date}>
          <input id={`date-${k}`} name="date" type="date" required defaultValue={meeting?.date} className={inputClass} aria-invalid={e.date ? true : undefined} />
        </Field>
        <Field name={`time-${k}`} label="Time (Eastern)" required>
          <input id={`time-${k}`} name="time" type="time" required defaultValue={meeting?.time} className={inputClass} aria-invalid={e.date ? true : undefined} />
        </Field>
        <Field name={`durationMin-${k}`} label="How long" hideOptional>
          <select id={`durationMin-${k}`} name="durationMin" defaultValue={meeting?.durationMin ?? 30} className={inputClass}>
            {LENGTHS.map((n) => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </Field>
        <Field name={`location-${k}`} label="Where" required error={e.location} hint="A video link, phone number or address. The member sees this.">
          <input id={`location-${k}`} name="location" required maxLength={500} defaultValue={meeting?.location ?? ""} className={inputClass} aria-invalid={e.location ? true : undefined} />
        </Field>
        {!meeting && (
          <Field name={`details-${k}`} label="Note for the member" className="sm:col-span-2">
            <textarea id={`details-${k}`} name="details" rows={2} className={inputClass} />
          </Field>
        )}
        <Field name={`teamNote-${k}`} label="Team note" hint="Only the team sees this." className="sm:col-span-2">
          <input id={`teamNote-${k}`} name="teamNote" maxLength={2000} defaultValue={meeting?.teamNote ?? ""} className={inputClass} />
        </Field>
      </div>
      <FormError message={state.error} />
      <FormSuccess message={done ? state.message : undefined} />
      <SubmitButton pendingText="Saving…" className={meeting ? secondaryButtonClass : undefined}>
        {meeting ? (meeting.status === "scheduled" ? "Save new time and email them" : "Schedule and email them") : "Schedule and email them"}
      </SubmitButton>
    </form>
  );
}

function TeamMeeting({ m }: { m: MeetingRow }) {
  const s = statusOf(m);
  const open = m.status === "requested" || (m.status === "scheduled" && !m.isPast);
  const [editing, setEditing] = useState(m.status === "requested");
  return (
    <li className={`hth-card p-5 ${open ? "" : "opacity-70"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-2xl leading-none text-gray-900">{m.topic}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.style}`}>{s.label}</span>
        <span className="text-sm text-[#606060]">asked {m.asked}</span>
      </div>
      <Facts m={m} team />
      {open && (
        <div className="mt-4 space-y-4 border-t border-gray-200 pt-4">
          {editing ? <ScheduleForm meeting={m} /> : (
            <button type="button" onClick={() => setEditing(true)} className="text-sm font-semibold text-[#910000] underline">Change the time or place</button>
          )}
          <CancelButton id={m.id} label={m.status === "requested" ? "Turn down this request" : "Cancel this meeting"} />
        </div>
      )}
    </li>
  );
}

export function TeamMeetingList({ meetings, empty: emptyText }: { meetings: MeetingRow[]; empty: string }) {
  if (meetings.length === 0) return emptyText ? <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">{emptyText}</p> : null;
  return <ul className="space-y-3">{meetings.map((m) => <TeamMeeting key={m.id} m={m} />)}</ul>;
}
