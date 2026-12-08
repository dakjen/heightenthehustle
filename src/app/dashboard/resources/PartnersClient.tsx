"use client";

import { useActionState, useState } from "react";
import { decideReferral, requestReferral, savePartner, updateReferralAsPartner } from "./partner-actions";
import { Field, FormError, FormSuccess, SubmitButton, checkboxClass, inputClass, invalidProps, secondaryButtonClass } from "@/app/components/form";
import type { FormState } from "@/types/form-state";

const empty: FormState = { message: "" };

export interface PartnerCard {
  id: number;
  name: string;
  specialty: string | null;
  description: string | null;
  url: string | null;
  acceptsReferrals: boolean;
}

function ReferralRequestForm({ partner, businesses, onDone }: { partner: PartnerCard; businesses: { id: number; name: string }[]; onDone: () => void }) {
  const [state, action] = useActionState(requestReferral, empty);
  const e = state.fieldErrors ?? {};
  if (state.message && !state.error) {
    return (
      <div className="mt-4 space-y-3">
        <FormSuccess message={state.message} />
        <button type="button" onClick={onDone} className="text-sm font-semibold text-[#910000] underline">Close</button>
      </div>
    );
  }
  return (
    <form action={action} className="mt-4 space-y-4 border-t border-gray-200 pt-4" noValidate>
      <input type="hidden" name="partnerId" value={partner.id} />
      {businesses.length > 1 && (
        <Field name={`businessId-${partner.id}`} label="For which business?" hideOptional>
          <select id={`businessId-${partner.id}`} name="businessId" defaultValue="" className={inputClass}>
            <option value="">Choose one…</option>
            {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
      )}
      <Field name={`message-${partner.id}`} label="What do you need help with?" required error={e.message}>
        <textarea id={`message-${partner.id}`} name="message" rows={3} required maxLength={2000} className={inputClass} aria-invalid={e.message ? true : undefined} />
      </Field>
      <label className="flex items-start gap-3 text-sm text-gray-900">
        <input type="checkbox" name="consent" className={`${checkboxClass} mt-0.5`} {...invalidProps("consent", e)} />
        <span>It&apos;s OK to share my name, email, phone number, business name and this note with {partner.name}.</span>
      </label>
      <FormError message={state.error} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingText="Sending…">Ask for a referral</SubmitButton>
        <button type="button" onClick={onDone} className="rounded-lg border-2 border-gray-300 px-5 py-2.5 font-semibold text-gray-800 hover:border-gray-400">Cancel</button>
      </div>
      <p className="text-xs text-[#606060]">Our team reviews every request first, then connects you.</p>
    </form>
  );
}

/** The "Our partners" block at the top of the Resources page. */
export function PartnersSection({ partners, businesses, myReferrals }: {
  partners: PartnerCard[];
  businesses: { id: number; name: string }[];
  myReferrals: { id: number; partnerName: string; status: string; date: string }[];
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (partners.length === 0) return null;
  return (
    <section aria-labelledby="partners-heading" className="mb-10">
      <h2 id="partners-heading" className="text-4xl text-gray-900">Our partners</h2>
      <p className="mt-1 text-[#606060]">Businesses we know and trust. Ask for a referral and our team will connect you.</p>
      <ul className="mt-5 grid gap-4 md:grid-cols-2">
        {partners.map((p) => (
          <li key={p.id} className="hth-card p-6">
            {p.specialty && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#910000]">{p.specialty}</p>}
            <h3 className="mt-1 text-2xl leading-tight text-gray-900">{p.name}</h3>
            {p.description && <p className="mt-2 whitespace-pre-wrap text-gray-800">{p.description}</p>}
            {open === p.id ? (
              <ReferralRequestForm partner={p} businesses={businesses} onDone={() => setOpen(null)} />
            ) : (
              <div className="mt-4 flex flex-wrap gap-3">
                {p.acceptsReferrals && (
                  <button type="button" onClick={() => setOpen(p.id)} className="rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000]">Ask for a referral</button>
                )}
                {p.url && (
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className={p.acceptsReferrals ? secondaryButtonClass : "rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000]"}>
                    Visit {p.name}<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {myReferrals.length > 0 && (
        <div className="mt-6 hth-card p-6">
          <h3 className="text-2xl text-gray-900">Your referral requests</h3>
          <ul className="mt-3 divide-y divide-gray-200">
            {myReferrals.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-semibold text-gray-900">{r.partnerName}</span>
                <span className="text-sm text-[#606060]">{r.status} · asked {r.date}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------- Team ----------

export interface PartnerAdminRow extends PartnerCard {
  contactName: string | null;
  contactEmail: string | null;
  loginEmail: string | null;
  isPublished: boolean;
}

export function PartnerForm({ partner, onDone }: { partner?: PartnerAdminRow; onDone?: () => void }) {
  const [state, action] = useActionState(savePartner, empty);
  const e = state.fieldErrors ?? {};
  const k = partner ? `p${partner.id}` : "new";
  return (
    <form action={action} key={partner ? undefined : state.message} className="space-y-5" noValidate>
      {partner && <input type="hidden" name="partnerId" value={partner.id} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name={`name-${k}`} label="Partner name" required error={e.name}>
          <input id={`name-${k}`} name="name" required defaultValue={partner?.name} className={inputClass} aria-invalid={e.name ? true : undefined} />
        </Field>
        <Field name={`specialty-${k}`} label="What they do" hint="A few words, e.g. Bookkeeping, Small business law.">
          <input id={`specialty-${k}`} name="specialty" defaultValue={partner?.specialty ?? ""} className={inputClass} />
        </Field>
        <Field name={`description-${k}`} label="Description" hint="Shown to members." className="sm:col-span-2">
          <textarea id={`description-${k}`} name="description" rows={3} defaultValue={partner?.description ?? ""} className={inputClass} />
        </Field>
        <Field name={`url-${k}`} label="Website or link" error={e.url} className="sm:col-span-2">
          <input id={`url-${k}`} name="url" type="url" placeholder="https://" defaultValue={partner?.url ?? ""} className={inputClass} aria-invalid={e.url ? true : undefined} />
        </Field>
        <Field name={`contactName-${k}`} label="Contact person">
          <input id={`contactName-${k}`} name="contactName" defaultValue={partner?.contactName ?? ""} className={inputClass} />
        </Field>
        <Field name={`contactEmail-${k}`} label="Contact email" error={e.contactEmail} hint="Where we email them about a new referral.">
          <input id={`contactEmail-${k}`} name="contactEmail" type="email" defaultValue={partner?.contactEmail ?? ""} className={inputClass} aria-invalid={e.contactEmail ? true : undefined} />
        </Field>
        <Field name={`loginEmail-${k}`} label="Their portal login email" error={e.loginEmail} hint="Optional. If the partner has a portal account, enter its email and they get a page listing their referrals." className="sm:col-span-2">
          <input id={`loginEmail-${k}`} name="loginEmail" type="email" defaultValue={partner?.loginEmail ?? ""} className={inputClass} aria-invalid={e.loginEmail ? true : undefined} />
        </Field>
        <label className="flex items-start gap-3 text-sm text-gray-900">
          <input type="checkbox" name="acceptsReferrals" defaultChecked={partner ? partner.acceptsReferrals : true} className={`${checkboxClass} mt-0.5`} />
          <span><strong>Takes referrals.</strong> Members see &ldquo;Ask for a referral&rdquo;. Untick for a link-only partner.</span>
        </label>
        <label className="flex items-start gap-3 text-sm text-gray-900">
          <input type="checkbox" name="isPublished" defaultChecked={partner?.isPublished ?? false} className={`${checkboxClass} mt-0.5`} />
          <span><strong>Published.</strong> Members can see this partner on the Resources page.</span>
        </label>
      </div>
      <FormError message={state.error} />
      <FormSuccess message={state.message && !state.error ? state.message : undefined} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingText="Saving…">{partner ? "Save partner" : "Add partner"}</SubmitButton>
        {onDone && <button type="button" onClick={onDone} className="rounded-lg border-2 border-gray-300 px-5 py-2.5 font-semibold text-gray-800 hover:border-gray-400">Close</button>}
      </div>
    </form>
  );
}

export function PartnerAdminList({ partners }: { partners: (PartnerAdminRow & { referralCount: number })[] }) {
  const [editing, setEditing] = useState<number | null>(null);
  if (partners.length === 0) return <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">No partners yet. Add the first one below.</p>;
  return (
    <ul className="space-y-3">
      {partners.map((p) => (
        <li key={p.id} className="hth-card p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-2xl leading-none text-gray-900">{p.name}</h3>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.isPublished ? "bg-green-100 text-green-900" : "bg-gray-200 text-gray-800"}`}>{p.isPublished ? "Published" : "Hidden"}</span>
                {!p.acceptsReferrals && <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-semibold text-gray-800">Link only</span>}
              </div>
              <p className="mt-1 text-sm text-[#606060]">
                {[p.specialty, p.contactName, p.contactEmail].filter(Boolean).join(" · ") || "No contact details yet"}
              </p>
              <p className="text-sm text-[#606060]">
                {p.referralCount} {p.referralCount === 1 ? "referral" : "referrals"} · {p.loginEmail ? `Portal login: ${p.loginEmail}` : "No portal login linked"}
              </p>
            </div>
            <button type="button" onClick={() => setEditing(editing === p.id ? null : p.id)} aria-expanded={editing === p.id} className="shrink-0 self-start rounded-lg border-2 border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:border-[#910000] hover:text-[#910000]">
              {editing === p.id ? "Close" : "Edit"}
            </button>
          </div>
          {editing === p.id && <div className="mt-5 border-t border-gray-200 pt-5"><PartnerForm partner={p} onDone={() => setEditing(null)} /></div>}
        </li>
      ))}
    </ul>
  );
}

export interface ReferralRow {
  id: number;
  partnerName: string;
  member: string;
  email: string;
  phone: string;
  businessName: string;
  businessFacts: string;
  message: string;
  status: string;
  statusLabel: string;
  date: string;
  teamNote: string;
  partnerNote: string;
}

const STATUS_STYLE: Record<string, string> = {
  requested: "bg-amber-100 text-amber-900",
  sent: "bg-green-100 text-green-900",
  contacted: "bg-green-100 text-green-900",
  closed: "bg-gray-200 text-gray-800",
  declined: "bg-[#f6e9e9] text-[#910000]",
};

function ReferralFacts({ r, showContact }: { r: ReferralRow; showContact: boolean }) {
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      <div><dt className="text-[#606060]">Member</dt><dd className="font-semibold text-gray-900">{r.member}</dd></div>
      <div><dt className="text-[#606060]">Business</dt><dd className="font-semibold text-gray-900">{r.businessName}{r.businessFacts ? ` · ${r.businessFacts}` : ""}</dd></div>
      {showContact && <div><dt className="text-[#606060]">Email</dt><dd className="break-words text-gray-900">{r.email}</dd></div>}
      {showContact && <div><dt className="text-[#606060]">Phone</dt><dd className="text-gray-900">{r.phone || "Not given"}</dd></div>}
      <div className="sm:col-span-2"><dt className="text-[#606060]">What they need</dt><dd className="whitespace-pre-wrap text-gray-900">{r.message || "—"}</dd></div>
    </dl>
  );
}

function TeamReferral({ r }: { r: ReferralRow }) {
  const [state, action] = useActionState(decideReferral, empty);
  const waiting = r.status === "requested" || r.status === "declined";
  return (
    <li className="hth-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xl text-gray-900">{r.businessName} → {r.partnerName}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status] ?? STATUS_STYLE.closed}`}>{r.statusLabel}</span>
        <span className="text-sm text-[#606060]">asked {r.date}</span>
      </div>
      <ReferralFacts r={r} showContact />
      {r.partnerNote && <p className="mt-3 rounded-lg bg-[#f6f6f6] px-4 py-3 text-sm text-gray-900"><strong>Note from the partner:</strong> {r.partnerNote}</p>}
      <form action={action} className="mt-4 space-y-3 border-t border-gray-200 pt-4">
        <input type="hidden" name="referralId" value={r.id} />
        <label htmlFor={`teamNote-${r.id}`} className="block text-sm font-semibold text-gray-900">Team note <span className="font-normal text-[#606060]">(only the team sees this)</span></label>
        <textarea id={`teamNote-${r.id}`} name="teamNote" rows={2} defaultValue={r.teamNote} className={inputClass} />
        <FormError message={state.error} />
        <FormSuccess message={state.message && !state.error ? state.message : undefined} />
        <div className="flex flex-wrap gap-3">
          {waiting && <button type="submit" name="do" value="send" className="rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000]">Send to {r.partnerName}</button>}
          {r.status === "requested" && <button type="submit" name="do" value="decline" className="rounded-lg border-2 border-gray-300 px-5 py-2.5 font-semibold text-gray-800 hover:border-gray-400">Don&apos;t send</button>}
          <button type="submit" name="do" value="note" className="rounded-lg border-2 border-gray-300 px-5 py-2.5 font-semibold text-gray-800 hover:border-gray-400">Save note</button>
        </div>
        {waiting && <p className="text-xs text-[#606060]">Sending emails the partner and the member, and lets the partner see this member&apos;s contact details.</p>}
      </form>
    </li>
  );
}

export function TeamReferralList({ referrals }: { referrals: ReferralRow[] }) {
  if (referrals.length === 0) return <p className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-[#606060]">No referral requests yet.</p>;
  return <ul className="space-y-3">{referrals.map((r) => <TeamReferral key={r.id} r={r} />)}</ul>;
}

function PartnerReferral({ r }: { r: ReferralRow }) {
  const [state, action] = useActionState(updateReferralAsPartner, empty);
  return (
    <li className="hth-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-2xl leading-none text-gray-900">{r.businessName}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status] ?? STATUS_STYLE.closed}`}>{r.statusLabel}</span>
        <span className="text-sm text-[#606060]">referred {r.date}</span>
      </div>
      <ReferralFacts r={r} showContact />
      <form action={action} className="mt-4 grid gap-4 border-t border-gray-200 pt-4 sm:grid-cols-2">
        <input type="hidden" name="referralId" value={r.id} />
        <Field name={`status-${r.id}`} label="Where this stands" hideOptional>
          <select id={`status-${r.id}`} name="status" defaultValue={r.status} className={inputClass}>
            <option value="sent">Not contacted yet</option>
            <option value="contacted">We&apos;ve been in touch</option>
            <option value="closed">Closed</option>
          </select>
        </Field>
        <Field name={`partnerNote-${r.id}`} label="Note for the HTH team">
          <input id={`partnerNote-${r.id}`} name="partnerNote" defaultValue={r.partnerNote} maxLength={2000} className={inputClass} />
        </Field>
        <div className="space-y-3 sm:col-span-2">
          <FormError message={state.error} />
          <FormSuccess message={state.message && !state.error ? state.message : undefined} />
          <SubmitButton pendingText="Saving…" className={secondaryButtonClass}>Save update</SubmitButton>
        </div>
      </form>
    </li>
  );
}

export function PartnerReferralList({ referrals }: { referrals: ReferralRow[] }) {
  if (referrals.length === 0) return <div className="hth-card p-8 text-center text-[#606060]">No referrals yet. When the Heighten The Hustle team refers a member to you, they show here.</div>;
  return <ul className="space-y-3">{referrals.map((r) => <PartnerReferral key={r.id} r={r} />)}</ul>;
}
