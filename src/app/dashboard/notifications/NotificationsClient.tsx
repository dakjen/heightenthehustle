"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Field, FormError, FormSuccess, SubmitButton, checkboxClass, inputClass } from "@/app/components/form";
import type { FeedItem } from "@/lib/notifications";
import type { FormState } from "@/types/form-state";
import { deleteAnnouncement, markNotificationsSeen, postAnnouncement } from "./actions";

const empty: FormState = { message: "" };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

function DeleteButton({ id }: { id: number }) {
  const [state, action, pending] = useActionState(deleteAnnouncement, empty);
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" onClick={() => setSure(true)} className="text-sm font-semibold text-[#606060] underline hover:text-[#910000]">Remove</button>;
  return (
    <form action={action} className="flex items-center gap-3 text-sm">
      <input type="hidden" name="announcementId" value={id} />
      <button type="submit" disabled={pending} className="font-semibold text-[#910000] underline">{pending ? "Removing…" : "Yes, remove for everyone"}</button>
      <button type="button" onClick={() => setSure(false)} className="text-[#606060] underline">Keep</button>
      {state.error && <span role="alert" className="text-[#910000]">{state.error}</span>}
    </form>
  );
}

/** The list. Opening it marks everything as seen, but what was new stays highlighted until you leave. */
export function Feed({ items, canDelete }: { items: FeedItem[]; canDelete: boolean }) {
  const [newKeys] = useState(() => new Set(items.filter((i) => i.isNew).map((i) => i.key)));
  useEffect(() => {
    void markNotificationsSeen();
  }, []);

  if (items.length === 0) {
    return (
      <div className="hth-card p-8 text-center">
        <p className="text-2xl text-gray-900">Nothing yet</p>
        <p className="mt-1 text-[#606060]">Announcements and updates will show up here.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const isNew = newKeys.has(item.key);
        const external = item.href ? /^https?:\/\//i.test(item.href) : false;
        return (
          <li key={item.key} className={`hth-card p-5 ${isNew ? "border-l-4 border-l-[#910000]" : ""}`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold uppercase tracking-[0.15em]">
              <span className={item.kind === "announcement" ? "text-[#910000]" : "text-[#4b4b4b]"}>{item.kind === "announcement" ? "Announcement" : "Update"}</span>
              {isNew && <span className="rounded-full bg-[#910000] px-2 py-0.5 text-[10px] tracking-wider text-white">New</span>}
              {canDelete && item.kind === "announcement" && item.audience && item.audience !== "everyone" && (
                <span className="text-[#606060]">{item.audience === "team" ? "Team only" : "Members only"}</span>
              )}
              <time dateTime={item.createdAt} className="ml-auto font-normal normal-case tracking-normal text-[#606060]" suppressHydrationWarning>{when(item.createdAt)}</time>
            </div>
            <h3 className="mt-2 text-2xl leading-tight text-gray-900">{item.title}</h3>
            {item.body && <p className="mt-2 whitespace-pre-wrap text-gray-800">{item.body}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              {item.href && (external
                ? <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-[#910000] underline">Open link</a>
                : <Link href={item.href} className="text-sm font-semibold text-[#910000] underline">Take a look</Link>)}
              {item.kind === "announcement" && item.from && <span className="text-sm text-[#606060]">From {item.from}</span>}
              {canDelete && item.kind === "announcement" && <span className="ml-auto"><DeleteButton id={item.id} /></span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function AnnouncementForm() {
  const [state, action] = useActionState(postAnnouncement, empty);
  const e = state.fieldErrors ?? {};
  const done = Boolean(state.message && !state.error);
  return (
    <form action={action} key={done ? state.message : "form"} className="space-y-5" noValidate>
      <Field name="title" label="Headline" required error={e.title}>
        <input id="title" name="title" required maxLength={140} className={inputClass} aria-invalid={e.title ? true : undefined} />
      </Field>
      <Field name="body" label="Announcement" required error={e.body}>
        <textarea id="body" name="body" rows={4} required className={inputClass} aria-invalid={e.body ? true : undefined} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="linkUrl" label="Link" error={e.linkUrl} hint="Optional. A page people should open.">
          <input id="linkUrl" name="linkUrl" type="url" placeholder="https://" className={inputClass} aria-invalid={e.linkUrl ? true : undefined} />
        </Field>
        <Field name="audience" label="Who sees it" hideOptional>
          <select id="audience" name="audience" defaultValue="everyone" className={inputClass}>
            <option value="everyone">Everyone</option>
            <option value="members">Members only</option>
            <option value="team">Team only</option>
          </select>
        </Field>
      </div>
      <label className="flex items-start gap-3 text-sm text-gray-900">
        <input type="checkbox" name="alsoEmail" className={`${checkboxClass} mt-0.5`} />
        <span><strong>Also email it to members.</strong> Sends a real email to every member who hasn&apos;t opted out. Leave unticked to post it in the portal only.</span>
      </label>
      <FormError message={state.error} />
      <FormSuccess message={done ? state.message : undefined} />
      <SubmitButton pendingText="Posting…">Post announcement</SubmitButton>
    </form>
  );
}
