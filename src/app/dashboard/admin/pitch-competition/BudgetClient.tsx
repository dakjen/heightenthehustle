"use client";

import { startTransition, useActionState, useState } from "react";
import { Field, FormError, SubmitButton, checkboxClass, inputClass } from "@/app/components/form";
import type { FormState } from "@/types/form-state";
import { addBudgetItem } from "./budget-actions";

const empty: FormState = { message: "" };

const WORDS = {
  sponsorship: { open: "Add a sponsorship", name: "Sponsor", notes: "Contact person, what they get in return, when the money is expected.", link: "Agreement, sponsor website or shared folder.", settled: "The money has already been received", submit: "Add sponsorship" },
  expense: { open: "Add an expense", name: "What is it for?", notes: "Vendor, due date, who is paying it.", link: "Quote, invoice or receipt.", settled: "This has already been paid", submit: "Add expense" },
  prize: { open: "Add a prize", name: "Prize", notes: "Who is funding it, what the winner has to do to receive it.", link: "Sponsor page or anything about the prize.", settled: "This prize has already been given out", submit: "Add prize" },
  document: { open: "Add a document link", name: "Name", notes: "What is in it, who has access.", link: "The link to the file or folder, in Box or anywhere else.", settled: "", submit: "Add link" },
} as const;

/** Add a sponsorship (money in), an expense or a prize (money out), or a document link. */
export function BudgetItemForm({ eventId, kind }: { eventId: number; kind: keyof typeof WORDS }) {
  const [state, action, pending] = useActionState(addBudgetItem, empty);
  const [open, setOpen] = useState(false);
  // Close the form after a successful save.
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (!state.error) setOpen(false);
  }
  const e = state.fieldErrors ?? {};
  const w = WORDS[kind];
  const id = (n: string) => `${kind}-${n}`;
  const doc = kind === "document";
  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white hover:bg-[#7a0000]">{w.open}</button>
        {state.message && !state.error && <span role="status" className="text-sm font-semibold text-green-800">{state.message}</span>}
      </div>
    );
  }
  return (
    <form
      className="space-y-4 rounded-xl bg-[#f6f6f6] p-4"
      noValidate
      // Sent by hand so what was typed stays put if something needs fixing.
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="kind" value={kind} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name={id("name")} label={w.name} required error={e.name} hint={kind === "prize" ? "For example: 1st place, People's Choice." : doc ? "For example: Final pitch decks, Sponsor logos, Run of show." : undefined} className={doc ? "sm:col-span-2" : ""}>
          <input id={id("name")} name="name" required maxLength={200} className={inputClass} aria-invalid={e.name ? true : undefined} />
        </Field>
        {!doc && (
          <Field name={id("amount")} label="Amount in dollars" required error={e.amount}>
            <input id={id("amount")} name="amount" required inputMode="decimal" placeholder="2500" className={inputClass} aria-invalid={e.amount ? true : undefined} />
          </Field>
        )}
        <Field name={id("link")} label="Link" hint={w.link} error={e.link} required={doc} className="sm:col-span-2">
          <input id={id("link")} name="link" type="url" required={doc} maxLength={500} placeholder="https://" className={inputClass} aria-invalid={e.link ? true : undefined} />
        </Field>
        <Field name={id("notes")} label="Notes" hint={w.notes} className="sm:col-span-2">
          <textarea id={id("notes")} name="notes" rows={3} maxLength={2000} className={inputClass} />
        </Field>
      </div>
      {!doc && (
        <label className="flex items-center gap-3 text-sm text-gray-900">
          <input type="checkbox" name="isSettled" className={checkboxClass} />
          <span>{w.settled}</span>
        </label>
      )}
      <FormError message={state.error} />
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton pendingText="Adding…" busy={pending}>{w.submit}</SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className="py-1 text-sm text-[#606060] underline">Close</button>
      </div>
    </form>
  );
}
