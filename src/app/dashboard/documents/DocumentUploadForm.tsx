"use client";

import { useDirectUploadForm } from "@/app/components/useDirectUploadForm";
import { useActionState, useState } from "react";
import { uploadDocument } from "./actions";
import { FormState } from "@/types/form-state";
import { Field, FormSection, SubmitButton, FormError, FormSuccess, inputClass, fileInputClass, invalidProps } from "@/app/components/form";
import { SENSITIVE_ACCEPT, needsPdfOrPhoto } from "@/lib/document-rules";

interface Props {
  kinds: readonly string[];
  businesses: { id: number; businessName: string }[];
  /** Admin uploading on a member's behalf. */
  ownerId?: number;
  ownerName?: string;
  /** Preselect a type, e.g. "W-9" from the missing-W-9 list. */
  defaultKind?: string;
}

export default function DocumentUploadForm({ kinds, businesses, ownerId, ownerName, defaultKind = "" }: Props) {
  const [state, formAction] = useActionState<FormState, FormData>(uploadDocument, { message: "" });
  const [kind, setKind] = useState(defaultKind);
  const [kindError, setKindError] = useState("");
  const strict = needsPdfOrPhoto(kind);
  // W-9s and IDs go through the stricter upload kind: PDF or photo, 15 MB, checked again on the server.
  const { onSubmit, busy, progress, uploadError } = useDirectUploadForm(formAction, { file: strict ? "sensitive-document" : "document" });
  const errors = state.fieldErrors ?? {};

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Require a document type before uploading directly to storage, so a missing type
    // never orphans a blob or sends a W-9 through the non-strict upload kind.
    if (!kind) {
      event.preventDefault();
      setKindError("Choose a document type.");
      return;
    }
    setKindError("");
    return onSubmit(event);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate key={state.message}>
      {ownerId && <input type="hidden" name="ownerId" value={ownerId} />}
      <FormSection
        title={ownerName ? `Upload for ${ownerName}` : "Upload a document"}
        description="Stored privately. Only you and the HTH team can open it."
      >
        <Field name="kind" label="Document type" required error={kindError || errors.kind}>
          <select
            id="kind"
            name="kind"
            required
            value={kind}
            onChange={(e) => { setKind(e.target.value); setKindError(""); }}
            className={inputClass}
            {...invalidProps("kind", kindError ? { ...errors, kind: kindError } : errors)}
          >
            <option value="" disabled>Choose one…</option>
            {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </Field>
        <Field name="title" label="Name" required error={errors.title} hint="e.g. 2026 W-9, Spring pitch deck">
          <input id="title" name="title" type="text" required maxLength={200} className={inputClass} {...invalidProps("title", errors)} />
        </Field>
        {businesses.length > 0 && (
          <Field name="businessId" label="Related business" hideOptional>
            <select id="businessId" name="businessId" defaultValue={businesses.length === 1 ? String(businesses[0].id) : ""} className={inputClass}>
              <option value="">Not business-specific</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.businessName}</option>)}
            </select>
          </Field>
        )}
        <Field
          name="file"
          label="File"
          required
          error={errors.file}
          hint={strict ? "A PDF, or a clear photo of every page (PNG, JPG, WebP or HEIC). Up to 15 MB." : "Documents, spreadsheets, decks, images, audio or video. Up to 250 MB."}
          className={businesses.length > 0 ? "" : "sm:col-span-2"}
        >
          <input id="file" name="file" type="file" required accept={strict ? SENSITIVE_ACCEPT : undefined} className={fileInputClass} {...invalidProps("file", errors)} />
        </Field>
        <Field
          name="notes"
          label="Notes"
          error={errors.notes}
          hint={strict ? "Don't type your SSN or tax ID here. It's already on the form." : undefined}
          className="sm:col-span-2"
        >
          <input id="notes" name="notes" type="text" maxLength={1000} placeholder="Anything the team should know about this file" className={inputClass} />
        </Field>
        <div className="sm:col-span-2 space-y-3">
          <FormError message={uploadError || state.error} />
          <FormSuccess message={state.message && !state.error ? state.message : undefined} />
          <SubmitButton busy={busy} pendingText={progress !== null ? `Uploading… ${progress}%` : "Uploading…"}>Upload securely</SubmitButton>
        </div>
      </FormSection>
    </form>
  );
}
