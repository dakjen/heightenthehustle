"use client";

import { useActionState, useState, useTransition } from "react";
import { upload } from "@vercel/blob/client";
import { submitApplication, submitDeck, uploadPhotos } from "./actions";
import { useDirectUploadForm } from "@/app/components/useDirectUploadForm";
import { Field, FormError, FormSuccess, SubmitButton, checkboxClass, fileInputClass, inputClass, invalidProps } from "@/app/components/form";
import type { DirectKind } from "@/lib/direct-uploads";
import type { FormState } from "@/types/form-state";

const empty: FormState = { message: "" };

export interface ApplyQuestion {
  id: number;
  label: string;
  help: string | null;
  type: string;
  options: string[];
  required: boolean;
}

export interface ApplyBusiness {
  id: number;
  name: string;
  facts: { label: string; value: string }[];
}

export function ApplyForm({ eventId, questions, businesses, accountBusinessName, answers, existingFiles, isUpdate }: {
  eventId: number;
  questions: ApplyQuestion[];
  businesses: ApplyBusiness[];
  accountBusinessName: string;
  answers: Record<string, string>;
  existingFiles: Record<string, string>;
  isUpdate: boolean;
}) {
  const [state, formAction] = useActionState(submitApplication, empty);
  const fileFields: Record<string, DirectKind> = Object.fromEntries(questions.filter((q) => q.type === "file").map((q) => [`q_${q.id}`, "submission" as DirectKind]));
  const { onSubmit, busy, progress, uploadError } = useDirectUploadForm(formAction, fileFields);
  const [businessId, setBusinessId] = useState(businesses.length === 1 ? String(businesses[0].id) : "");
  const e = state.fieldErrors ?? {};
  const business = businesses.find((b) => String(b.id) === businessId);
  const done = Boolean(state.message && !state.error);

  if (done) {
    return (
      <div className="space-y-3">
        <FormSuccess message={state.message} />
        {<p className="text-gray-900"><strong>Next step:</strong> <a href="#review-call" className="font-semibold text-[#910000] underline">schedule your application review meeting</a>, a 15-minute call with Brittni and Dakotah.</p>}
        <p className="text-sm text-[#606060]">You can come back and update your answers until applications close.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <input type="hidden" name="eventId" value={eventId} />

      <section>
        <h3 className="text-2xl text-gray-900">Your business</h3>
        <p className="mt-1 text-sm text-[#606060]">We already have this from your profile, so you don&apos;t need to enter it again.</p>
        {businesses.length === 0 ? (
          <p className="mt-4 rounded-lg bg-[#f6f6f6] p-4 text-sm text-gray-800">
            Applying as <strong>{accountBusinessName}</strong>. You haven&apos;t added a business profile yet. You can still apply, and{" "}
            <a href="/dashboard/businesses" className="font-semibold text-[#910000] underline">adding your business</a> gives our team the full picture.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {businesses.length > 1 && (
              <Field name="businessId" label="Which business is applying?" required error={e.businessId}>
                <select id="businessId" name="businessId" value={businessId} onChange={(ev) => setBusinessId(ev.target.value)} className={inputClass} {...invalidProps("businessId", e)}>
                  <option value="">Choose one…</option>
                  {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
            )}
            {businesses.length === 1 && <input type="hidden" name="businessId" value={businesses[0].id} />}
            {business && (
              <dl className="grid gap-x-6 gap-y-3 rounded-lg bg-[#f6f6f6] p-4 sm:grid-cols-2">
                {business.facts.filter((f) => f.value).map((f) => (
                  <div key={f.label} className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-[#606060]">{f.label}</dt>
                    <dd className="break-words text-sm text-gray-900">{f.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="text-sm text-[#606060]">Something out of date? <a href="/dashboard/businesses" className="font-semibold text-[#910000] underline">Update your business profile</a> first.</p>
          </div>
        )}
      </section>

      {questions.length > 0 && (
        <section className="space-y-5">
          <h3 className="text-2xl text-gray-900">Application questions</h3>
          {questions.map((q) => {
            const name = `q_${q.id}`;
            const saved = answers[String(q.id)] ?? "";
            const common = { id: name, name, className: inputClass, ...invalidProps(name, e) };
            return (
              <Field key={q.id} name={name} label={q.label} required={q.required} error={e[name]} hint={q.help ?? undefined}>
                {q.type === "long" ? (
                  <textarea {...common} rows={5} defaultValue={saved} maxLength={5000} />
                ) : q.type === "choice" ? (
                  <select {...common} defaultValue={saved}>
                    <option value="">Choose one…</option>
                    {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : q.type === "yesno" ? (
                  <select {...common} defaultValue={saved}>
                    <option value="">Choose one…</option>
                    <option>Yes</option>
                    <option>No</option>
                  </select>
                ) : q.type === "file" ? (
                  <>
                    <input id={name} name={name} type="file" className={fileInputClass} {...invalidProps(name, e)} />
                    {existingFiles[String(q.id)] && <p className="mt-1 text-xs text-[#606060]">Already uploaded: {existingFiles[String(q.id)]}. Choose a file only to replace it.</p>}
                  </>
                ) : (
                  <input {...common} type="text" inputMode={q.type === "number" || q.type === "money" ? "decimal" : undefined} placeholder={q.type === "money" ? "$" : undefined} defaultValue={saved} maxLength={500} />
                )}
              </Field>
            );
          })}
        </section>
      )}

      <div className="space-y-3">
        <FormError message={uploadError || state.error} />
        <SubmitButton busy={busy} pendingText={progress !== null ? `Uploading… ${progress}%` : "Sending…"}>
          {isUpdate ? "Update my application" : "Submit my application"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeckForm({ eventId }: { eventId: number }) {
  const [state, formAction] = useActionState(submitDeck, empty);
  const { onSubmit, busy, progress, uploadError } = useDirectUploadForm(formAction, { deck: "submission" });
  const e = state.fieldErrors ?? {};
  if (state.message && !state.error) return <FormSuccess message={state.message} />;
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <input type="hidden" name="eventId" value={eventId} />
      <Field name="deck" label="Your final pitch deck" required error={e.deck} hint="PowerPoint, PDF, Keynote or Google Slides export. Up to 250 MB.">
        <input id="deck" name="deck" type="file" required className={fileInputClass} {...invalidProps("deck", e)} />
      </Field>
      <label className="flex items-start gap-3 text-sm text-gray-900">
        <input type="checkbox" name="final" className={`${checkboxClass} mt-0.5`} {...invalidProps("final", e)} />
        <span>This is my final pitch deck. I understand I can&apos;t change or replace it after I submit.</span>
      </label>
      <FormError message={uploadError || state.error} />
      <SubmitButton busy={busy} pendingText={progress !== null ? `Uploading… ${progress}%` : "Submitting…"}>Submit final pitch deck</SubmitButton>
    </form>
  );
}

const MB = 1024 * 1024;
const MAX_PHOTOS = 20;

export function PhotoForm({ eventId }: { eventId: number }) {
  const [state, formAction] = useActionState(uploadPhotos, empty);
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const files = Array.from((form.elements.namedItem("photos") as HTMLInputElement).files ?? []);
    setError("");
    if (files.length === 0) return setError("Choose at least one photo.");
    if (files.length > MAX_PHOTOS) return setError(`Add up to ${MAX_PHOTOS} photos at a time.`);
    try {
      const res = await fetch("/api/blob/upload?kind=image");
      if (!res.ok) throw new Error(res.status === 401 ? "Your session expired. Please sign in again." : "You can't upload here.");
      const info = (await res.json()) as { prefix: string; access: "public" | "private"; maxBytes: number };
      const fd = new FormData();
      fd.set("eventId", String(eventId));
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > info.maxBytes) throw new Error(`"${file.name}" is too large. Photos can be up to ${Math.round(info.maxBytes / MB)} MB each.`);
        setUploading(`Uploading photo ${i + 1} of ${files.length}…`);
        const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(-100);
        const blob = await upload(`${info.prefix}${Date.now()}-${safeName}`, file, { access: info.access, handleUploadUrl: "/api/blob/upload", clientPayload: "image" });
        fd.set(`photo_${i}__blob`, JSON.stringify({ pathname: blob.pathname, name: file.name }));
      }
      form.reset();
      startTransition(() => formAction(fd));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setUploading("");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field name="photos" label="Photos" required hint={`JPG or PNG. Up to ${MAX_PHOTOS} at a time.`}>
        <input id="photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple className={fileInputClass} />
      </Field>
      <FormError message={error || state.error} />
      <FormSuccess message={state.message || undefined} />
      <SubmitButton busy={Boolean(uploading) || pending} pendingText={uploading || "Saving…"}>Upload photos</SubmitButton>
    </form>
  );
}
