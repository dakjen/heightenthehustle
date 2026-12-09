"use client";

import { useActionState, useState } from "react";
import { Field, FormError, FormSuccess, SubmitButton, checkboxClass, inputClass } from "@/app/components/form";
import type { CallView } from "@/lib/calls";
import type { FormState } from "@/types/form-state";
import { bookCall, cancelBooking, openCallTimes, removeCallTime, setCallWhere } from "./actions";

const empty: FormState = { message: "" };
const LENGTHS = [15, 20, 30, 45, 60, 90];

function Where({ where }: { where: string }) {
  return /^https?:\/\/\S+$/i.test(where)
    ? <a href={where} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-[#910000] underline">Join the call</a>
    : <span>{where}</span>;
}

function Confirm({ action, name, id, ask, yes, pendingText }: { action: (prev: FormState, fd: FormData) => Promise<FormState>; name: string; id: number; ask: string; yes: string; pendingText: string }) {
  const [state, run, pending] = useActionState(action, empty);
  const [sure, setSure] = useState(false);
  if (state.message && !state.error) return <p role="status" className="text-sm font-semibold text-gray-700">{state.message}</p>;
  if (!sure) return <button type="button" onClick={() => setSure(true)} className="py-1 text-sm font-semibold text-[#606060] underline hover:text-[#910000]">{ask}</button>;
  return (
    <form action={run} className="flex flex-wrap items-center gap-3 text-sm">
      <input type="hidden" name={name} value={id} />
      <button type="submit" disabled={pending} className="py-1 font-semibold text-[#910000] underline">{pending ? pendingText : yes}</button>
      <button type="button" onClick={() => setSure(false)} className="py-1 text-[#606060] underline">Keep it</button>
      {state.error && <span role="alert" className="text-[#910000]">{state.error}</span>}
    </form>
  );
}

function BookButton({ slotId }: { slotId: number }) {
  const [state, action, pending] = useActionState(bookCall, empty);
  if (state.message && !state.error) return <p role="status" className="text-sm font-semibold text-green-800">{state.message}</p>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="slotId" value={slotId} />
      <button type="submit" disabled={pending} className="rounded-lg bg-[#910000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7a0000] disabled:opacity-60">{pending ? "Booking…" : "Book this time"}</button>
      {state.error && <span role="alert" className="text-sm text-[#910000]">{state.error}</span>}
    </form>
  );
}

// ---------- Members ----------

/** A member's calls: booked ones and group calls first, then open times to pick from. */
export function MemberCalls({ calls, showContext = true }: { calls: CallView[]; showContext?: boolean }) {
  const mine = calls.filter((c) => c.myBookingId || c.isGroup);
  // One call per pitch competition, support request or class: once it's booked, the other times there are hidden.
  const place = (c: CallView) => `${c.kind}:${c.refId}`;
  const bookedPlaces = new Set(calls.filter((c) => c.myBookingId).map(place));
  const open = calls.filter((c) => !c.myBookingId && !c.isGroup && !bookedPlaces.has(place(c)));
  const openPlaces = [...new Map(open.map((c) => [place(c), c])).values()];
  const heading = (c: CallView) => (showContext && c.context ? `${c.kindLabel}: ${c.context}` : c.kindLabel);
  return (
    <div className="space-y-6">
      {mine.length > 0 && (
        <ul className="space-y-3">
          {mine.map((c) => (
            <li key={c.slotId} className="hth-card border-l-4 !border-l-green-700 p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-green-800">{c.isGroup ? "Group call" : "Your call is booked"}</p>
              <h3 className="mt-1 text-2xl leading-tight text-gray-900">{heading(c)}</h3>
              <p className="mt-1 text-gray-900">{c.when} ({c.durationMin} minutes){c.hostName ? `, with ${c.hostName}` : ""}</p>
              <p className="mt-1 text-sm text-gray-800">{c.where ? <Where where={c.where} /> : "We'll send the link or number before the call."}</p>
              {c.note && <p className="mt-2 whitespace-pre-wrap text-sm text-[#4b4b4b]">{c.note}</p>}
              {c.myBookingId && <div className="mt-3 border-t border-gray-200 pt-2"><Confirm action={cancelBooking} name="bookingId" id={c.myBookingId} ask="Cancel or pick a different time" yes="Yes, cancel my call" pendingText="Cancelling…" /></div>}
            </li>
          ))}
        </ul>
      )}
      {openPlaces.map((p) => (
        <div key={place(p)}>
          {showContext && <h3 className="text-2xl leading-tight text-gray-900">{heading(p)}</h3>}
          <p className="mb-3 text-sm text-[#606060]">Open times. Pick one. They go to whoever books first.</p>
          <ul className="space-y-2">
            {open.filter((c) => place(c) === place(p)).map((c) => (
              <li key={c.slotId} className="hth-card flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
                <div>
                  <p className="font-semibold text-gray-900">{c.when} <span className="font-normal text-[#606060]">({c.durationMin} minutes)</span></p>
                  {c.hostName && <p className="text-sm text-[#4b4b4b]">With {c.hostName}</p>}
                  {c.note && <p className="mt-1 whitespace-pre-wrap text-sm text-[#4b4b4b]">{c.note}</p>}
                </div>
                <BookButton slotId={c.slotId} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ---------- Team ----------

export function OpenTimesForm({ contexts, team, meId }: { contexts: { value: string; label: string; group: string }[]; team: { id: number; name: string }[]; meId: number }) {
  const [state, action] = useActionState(openCallTimes, empty);
  const [context, setContext] = useState("");
  const [who, setWho] = useState("one");
  // After a successful save the fields clear, so clear what we remember about them too.
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (!state.error) {
      setContext("");
      setWho("one");
    }
  }
  const e = state.fieldErrors ?? {};
  const support = context.startsWith("support:");
  const group = who === "group" && !support;
  const groups = [...new Set(contexts.map((c) => c.group))];
  return (
    <form
      action={action}
      className="space-y-5"
      noValidate
      // The fields clear themselves after a successful save, so read the choices from the form itself.
      onChange={(ev) => {
        const fd = new FormData(ev.currentTarget);
        const next = String(fd.get("context") ?? "");
        // Application review meetings are 15 minutes.
        const length = ev.currentTarget.elements.namedItem("durationMin");
        if (next !== context && next.startsWith("review:") && length instanceof HTMLSelectElement) length.value = "15";
        setContext(next);
        setWho(String(fd.get("who") ?? "one"));
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="context" label="What is the call for?" required error={e.context} className="sm:col-span-2" hint="Application review: everyone who applied can book. Pitch prep: the people chosen to pitch. Support request: the member who asked. Class: everyone enrolled.">
          <select id="context" name="context" required defaultValue="" className={inputClass} aria-invalid={e.context ? true : undefined}>
            <option value="">Choose one…</option>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {contexts.filter((c) => c.group === g).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-sm font-semibold text-gray-900">Who on the team is the call with?</legend>
          <p className="mb-2 text-xs text-[#606060]">Members see these names. Everyone ticked is told when someone books. Tick more than one for a call with several of you.</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-900">
            {team.map((t) => (
              <label key={t.id} className="flex items-center gap-2"><input type="checkbox" name="with" value={t.id} defaultChecked={t.id === meId} className={checkboxClass} /> {t.name}{t.id === meId ? " (you)" : ""}</label>
            ))}
          </div>
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-semibold text-gray-900">Who is invited?</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-900">
            <label className="flex items-center gap-2"><input type="radio" name="who" value="one" defaultChecked /> One person at a time. They book a time.</label>
            <label className={`flex items-center gap-2 ${support ? "opacity-50" : ""}`}><input type="radio" name="who" value="group" disabled={support} /> The whole group together. No booking.</label>
          </div>
        </fieldset>
        <Field name="date" label="Date" required error={e.date}>
          <input id="date" name="date" type="date" required className={inputClass} aria-invalid={e.date ? true : undefined} />
        </Field>
        <Field name="durationMin" label="Length of each call" hideOptional>
          <select id="durationMin" name="durationMin" defaultValue={30} className={inputClass}>
            {LENGTHS.map((n) => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </Field>
        <Field name="from" label="Start time (Eastern)" required>
          <input id="from" name="from" type="time" required className={inputClass} aria-invalid={e.date ? true : undefined} />
        </Field>
        {!group && (
          <Field name="to" label="Until" error={e.to} hint="Optional. Fills the window with back-to-back times, e.g. 1:00 to 3:00 at 30 minutes makes four.">
            <input id="to" name="to" type="time" className={inputClass} aria-invalid={e.to ? true : undefined} />
          </Field>
        )}
        <Field name="location" label="Where" hint="A video link, phone number or address. Leave blank if you'll send it later." className="sm:col-span-2">
          <input id="location" name="location" maxLength={500} className={inputClass} />
        </Field>
        <Field name="note" label="Note for the people invited" className="sm:col-span-2">
          <input id="note" name="note" maxLength={1000} className={inputClass} />
        </Field>
      </div>
      <label className="flex items-start gap-3 text-sm text-gray-900">
        <input type="checkbox" name="tell" defaultChecked className={`${checkboxClass} mt-0.5`} />
        <span><strong>Email the people who can {group ? "join" : "book"}.</strong> Untick to only put a notification in the portal.</span>
      </label>
      <FormError message={state.error} />
      <FormSuccess message={state.message && !state.error ? state.message : undefined} />
      <SubmitButton pendingText="Opening…">{group ? "Schedule the call" : "Open these times"}</SubmitButton>
    </form>
  );
}

/** Add the link or place later, or change it. Whoever is on the call is told. */
function WhereEditor({ slotId, where }: { slotId: number; where: string | null }) {
  const [state, action, pending] = useActionState(setCallWhere, empty);
  const [editing, setEditing] = useState(false);
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (!state.error) setEditing(false);
  }
  if (!editing) {
    return (
      <p className="text-sm text-gray-800">
        {where ? <span className="break-all">{where}</span> : <span className="text-amber-800">No link or place yet</span>}{" "}
        <button type="button" onClick={() => setEditing(true)} className="py-1 font-semibold text-[#910000] underline">{where ? "Change" : "Add it"}</button>
        {state.message && !state.error && <span role="status" className="ml-2 font-semibold text-green-800">{state.message}</span>}
      </p>
    );
  }
  return (
    <form action={action} className="mt-1 flex flex-wrap items-center gap-2">
      <input type="hidden" name="slotId" value={slotId} />
      <label htmlFor={`where-${slotId}`} className="sr-only">Video link, phone number or address</label>
      <input id={`where-${slotId}`} name="location" required maxLength={500} defaultValue={where ?? ""} placeholder="Video link, phone number or address" className={`${inputClass} max-w-md`} />
      <button type="submit" disabled={pending} className="rounded-lg bg-[#910000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7a0000] disabled:opacity-60">{pending ? "Saving…" : "Save and tell them"}</button>
      <button type="button" onClick={() => setEditing(false)} className="py-1 text-sm text-[#606060] underline">Close</button>
      {state.error && <span role="alert" className="text-sm text-[#910000]">{state.error}</span>}
    </form>
  );
}

export function TeamCalls({ calls }: { calls: CallView[] }) {
  if (calls.length === 0) return <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">No call times open. Add some below.</p>;
  const places = [...new Map(calls.map((c) => [`${c.kind}:${c.refId}`, c])).values()];
  return (
    <div className="space-y-8">
      {places.map((p) => {
        const here = calls.filter((c) => c.kind === p.kind && c.refId === p.refId);
        const booked = here.filter((c) => c.taken).length;
        const bookable = here.filter((c) => !c.isGroup).length;
        return (
          <section key={`${p.kind}:${p.refId}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#910000]">{p.kindLabel}</p>
            <h3 className="text-2xl leading-tight text-gray-900">{p.context || "No longer exists"}</h3>
            {bookable > 0 && <p className="text-sm text-[#606060]">{booked} of {bookable} booked</p>}
            <ul className="mt-3 space-y-2">
              {here.map((c) => (
                <li key={c.slotId} className={`hth-card flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4 ${c.isPast ? "opacity-70" : ""}`}>
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{c.when} <span className="font-normal text-[#606060]">({c.durationMin} minutes)</span></p>
                    <p className="text-sm text-gray-900"><span className="font-semibold">With:</span> {c.hostName ?? "nobody set"}</p>
                    {c.isGroup
                      ? <p className="text-sm text-gray-800">Group call</p>
                      : c.booked.length
                        ? c.booked.map((b) => <p key={b.email} className="text-sm text-gray-900"><span className="font-semibold text-green-800">Booked:</span> {b.name}{b.business ? `, ${b.business}` : ""} · <a href={`mailto:${b.email}`} className="underline">{b.email}</a></p>)
                        : <p className="text-sm text-[#606060]">Open, nobody yet</p>}
                    <WhereEditor slotId={c.slotId} where={c.where} />
                    {c.note && <p className="whitespace-pre-wrap text-sm text-[#4b4b4b]">{c.note}</p>}
                  </div>
                  <Confirm action={removeCallTime} name="slotId" id={c.slotId} ask="Remove" yes={c.taken ? "Yes, cancel and email them" : "Yes, remove"} pendingText="Removing…" />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
