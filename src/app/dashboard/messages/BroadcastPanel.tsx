"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import type { Demographic, Location } from "@/db/schema";
import type { FormState } from "@/types/form-state";
import { getBroadcastPreview, sendMassMessage } from "./actions";
import type { BroadcastAudience, BroadcastPreview, MassMessageItem } from "./types";
import {
  checkboxClass,
  FormError,
  FormSuccess,
  inputClass,
  primaryButtonClass,
  SubmitButton,
} from "@/app/components/form";

interface BroadcastPanelProps {
  locations: Location[];
  demographics: Demographic[];
  sentBroadcasts: MassMessageItem[];
}

const AUDIENCE_OPTIONS: { value: BroadcastAudience; title: string; description: string }[] = [
  {
    value: "all_members",
    title: "All members",
    description: "Every approved member in the portal.",
  },
  {
    value: "filtered_members",
    title: "Filtered members",
    description: "Target by business location or demographics.",
  },
  {
    value: "team",
    title: "HTH team",
    description: "Internal staff and admins only.",
  },
];

const LOCATION_CATEGORIES: Location["category"][] = ["City", "Region", "State"];
const DEMOGRAPHIC_CATEGORIES: Demographic["category"][] = ["Gender", "Race", "Religion"];

const fullDateFmt = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export default function BroadcastPanel({
  locations,
  demographics,
  sentBroadcasts,
}: BroadcastPanelProps) {
  const [state, formAction] = useActionState<FormState, FormData>(sendMassMessage, { message: "" });
  const [audience, setAudience] = useState<BroadcastAudience>("all_members");
  const [selectedLocations, setSelectedLocations] = useState<number[]>([]);
  const [selectedDemographics, setSelectedDemographics] = useState<number[]>([]);
  const [excludeOptedOut, setExcludeOptedOut] = useState(true);
  const [content, setContent] = useState("");
  const [showSample, setShowSample] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [preview, setPreview] = useState<BroadcastPreview>({
    totalRecipients: 0,
    emailableRecipients: 0,
    optedOutCount: 0,
    sample: [],
  });

  const locationMap = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations]);
  const demographicMap = useMemo(() => new Map(demographics.map((d) => [d.id, d.name])), [demographics]);

  useEffect(() => {
    let cancelled = false;
    setLoadingPreview(true);
    getBroadcastPreview(audience, selectedLocations, selectedDemographics, excludeOptedOut).then(
      (res) => {
        if (!cancelled) {
          setPreview(res);
          setLoadingPreview(false);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [audience, selectedLocations, selectedDemographics, excludeOptedOut]);

  useEffect(() => {
    if (state?.message && !state.error) {
      setContent("");
    }
  }, [state]);

  const toggleLocation = (id: number) => {
    setSelectedLocations((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleDemographic = (id: number) => {
    setSelectedDemographics((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const clearFilters = () => {
    setSelectedLocations([]);
    setSelectedDemographics([]);
  };

  const activeFilterCount = selectedLocations.length + selectedDemographics.length;
  const canSend = content.trim().length > 0 && preview.totalRecipients > 0 && !loadingPreview;

  return (
    <div className="grid gap-6 @5xl:grid-cols-12 items-start">
      {/* Composer */}
      <section className="hth-card p-6 @3xl:p-8 @5xl:col-span-7">
        <form action={formAction} className="space-y-8">
          <input type="hidden" name="audience" value={audience} />
          {audience === "filtered_members" &&
            selectedLocations.map((id) => (
              <input key={`loc-${id}`} type="hidden" name="locations" value={id} />
            ))}
          {audience === "filtered_members" &&
            selectedDemographics.map((id) => (
              <input key={`demo-${id}`} type="hidden" name="demographics" value={id} />
            ))}

          {/* Step 01: Audience */}
          <div>
            <div className="mb-4 flex items-start gap-3.5">
              <span className="font-display text-3xl leading-none text-[#910000]">01</span>
              <div>
                <h2 className="text-2xl leading-tight text-gray-900">Choose your audience</h2>
                <p className="text-sm text-gray-600">
                  Each person gets this message in their portal inbox and by email unless they opted out.
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 @xl:grid-cols-3" role="radiogroup" aria-label="Broadcast audience">
              {AUDIENCE_OPTIONS.map((opt) => {
                const selected = audience === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAudience(opt.value)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-[#910000] bg-[#910000]/[0.04] ring-1 ring-[#910000]"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-semibold ${selected ? "text-[#910000]" : "text-gray-900"}`}>
                        {opt.title}
                      </span>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected ? "border-[#910000] bg-[#910000]" : "border-gray-300"
                        }`}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-600 leading-snug">{opt.description}</p>
                  </button>
                );
              })}
            </div>

            {/* Filter controls when "Filtered members" is chosen */}
            {audience === "filtered_members" && (
              <div className="mt-5 space-y-5 rounded-xl border border-gray-200 bg-[#fafafa] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">
                    Targeting filters {activeFilterCount > 0 ? `(${activeFilterCount} selected)` : ""}
                  </p>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-xs font-semibold text-[#910000] hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                {/* Locations grouped by category */}
                {locations.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-gray-900">Locations</p>
                    <div className="space-y-3">
                      {LOCATION_CATEGORIES.map((cat) => {
                        const group = locations.filter((l) => l.category === cat);
                        if (group.length === 0) return null;
                        return (
                          <div key={cat}>
                            <p className="mb-1.5 text-xs font-medium text-gray-500">{cat}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {group.map((loc) => {
                                const on = selectedLocations.includes(loc.id);
                                return (
                                  <button
                                    key={loc.id}
                                    type="button"
                                    onClick={() => toggleLocation(loc.id)}
                                    aria-pressed={on}
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                      on
                                        ? "border-[#910000] bg-[#910000] text-white"
                                        : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"
                                    }`}
                                  >
                                    {loc.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Demographics grouped by category */}
                {demographics.length > 0 && (
                  <div className="space-y-3 border-t border-gray-200 pt-4">
                    <p className="text-sm font-semibold text-gray-900">Demographics</p>
                    <div className="space-y-3">
                      {DEMOGRAPHIC_CATEGORIES.map((cat) => {
                        const group = demographics.filter((d) => d.category === cat);
                        if (group.length === 0) return null;
                        return (
                          <div key={cat}>
                            <p className="mb-1.5 text-xs font-medium text-gray-500">{cat}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {group.map((demo) => {
                                const on = selectedDemographics.includes(demo.id);
                                return (
                                  <button
                                    key={demo.id}
                                    type="button"
                                    onClick={() => toggleDemographic(demo.id)}
                                    aria-pressed={on}
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                      on
                                        ? "border-[#2b2b2b] bg-[#2b2b2b] text-white"
                                        : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"
                                    }`}
                                  >
                                    {demo.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Opt-out control + live recipient summary */}
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-gray-200 bg-[#f6f6f6] p-4 @xl:flex-row @xl:items-center @xl:justify-between">
              <div className="flex items-baseline gap-3">
                <span className="font-display text-4xl leading-none text-[#910000] tabular-nums">
                  {loadingPreview ? "…" : preview.totalRecipients}
                </span>
                <div className="text-sm">
                  <p className="font-semibold text-gray-900">
                    {preview.totalRecipients === 1 ? "recipient" : "recipients"}
                  </p>
                  <p className="text-xs text-gray-600">
                    {loadingPreview
                      ? "Calculating audience…"
                      : audience === "filtered_members" && activeFilterCount === 0
                        ? "Pick at least one location or demographic above."
                        : `${preview.emailableRecipients} will also receive an email${
                            preview.optedOutCount > 0 ? ` · ${preview.optedOutCount} opted out of email` : ""
                          }`}
                  </p>
                </div>
              </div>
              {preview.sample.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSample((v) => !v)}
                  className="self-start text-xs font-semibold text-[#910000] hover:underline sm:self-center"
                >
                  {showSample ? "Hide recipient list" : "Preview recipients"}
                </button>
              )}
            </div>

            {showSample && preview.sample.length > 0 && (
              <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-gray-200 bg-white">
                <ul className="divide-y divide-gray-100 text-sm">
                  {preview.sample.map((person) => (
                    <li key={person.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                      <div className="min-w-0">
                        <span className="font-medium text-gray-900">{person.name}</span>
                        {person.businessName && (
                          <span className="text-gray-500"> · {person.businessName}</span>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-gray-400">
                        {person.isOptedOut ? "Inbox only" : "Inbox + Email"}
                      </span>
                    </li>
                  ))}
                  {preview.totalRecipients > preview.sample.length && (
                    <li className="px-3.5 py-2 text-xs text-gray-500">
                      and {preview.totalRecipients - preview.sample.length} more…
                    </li>
                  )}
                </ul>
              </div>
            )}

            <label className="mt-3.5 inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                name="excludeOptedOut"
                checked={excludeOptedOut}
                onChange={(e) => setExcludeOptedOut(e.target.checked)}
                className={checkboxClass}
              />
              <span>Exclude people who opted out of announcements from inbox delivery too</span>
            </label>
          </div>

          {/* Step 02: Message */}
          <div className="border-t border-gray-100 pt-6">
            <div className="mb-4 flex items-start gap-3.5">
              <span className="font-display text-3xl leading-none text-[#910000]">02</span>
              <div>
                <h2 className="text-2xl leading-tight text-gray-900">Write the message</h2>
                <p className="text-sm text-gray-600">
                  Replies from recipients will land directly in your Inbox as individual conversations.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="massMessageContent" className="sr-only">
                Broadcast message
              </label>
              <textarea
                id="massMessageContent"
                name="massMessageContent"
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Share a grant deadline, upcoming event, or important update…"
                required
                className={inputClass}
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-gray-400">
                <span>Plain text · line breaks are preserved</span>
                {content.length > 0 && (
                  <span className={content.length > 4500 ? "text-[#910000] font-medium" : ""}>
                    {content.length.toLocaleString()} / 5,000
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <FormSuccess message={state?.message} />
              <FormError message={state?.error} />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <SubmitButton
                pendingText="Sending broadcast…"
                busy={!canSend}
                className={`${primaryButtonClass} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {preview.totalRecipients > 0
                  ? `Send to ${preview.totalRecipients} ${preview.totalRecipients === 1 ? "person" : "people"}`
                  : "Send broadcast"}
              </SubmitButton>
            </div>
          </div>
        </form>
      </section>

      {/* Sent history */}
      <section className="hth-card p-6 @3xl:p-8 @5xl:col-span-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-2xl leading-tight text-gray-900">Sent broadcasts</h2>
          <span className="text-xs font-medium text-gray-400">{sentBroadcasts.length} total</span>
        </div>

        {sentBroadcasts.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-gray-200 p-6 text-center">
            <p className="text-sm font-medium text-gray-700">No broadcasts sent yet</p>
            <p className="mt-1 text-xs text-gray-500">
              Announcements you send here will be logged with their timestamp and targeting.
            </p>
          </div>
        ) : (
          <ol className="mt-5 max-h-[38rem] space-y-3 overflow-y-auto pr-1">
            {sentBroadcasts.map((msg) => {
              const locTags = (msg.targetLocationIds ?? [])
                .map((id) => locationMap.get(id))
                .filter((name): name is string => Boolean(name));
              const demoTags = (msg.targetDemographicIds ?? [])
                .map((id) => demographicMap.get(id))
                .filter((name): name is string => Boolean(name));
              const hasFilters = locTags.length > 0 || demoTags.length > 0;

              return (
                <li
                  key={msg.id}
                  className="rounded-xl border border-gray-200 bg-[#fafafa] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                    <span className="font-semibold text-gray-800">{msg.adminName}</span>
                    <time dateTime={msg.timestamp}>{fullDateFmt.format(new Date(msg.timestamp))}</time>
                  </div>

                  {hasFilters && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {locTags.map((tag) => (
                        <span
                          key={`l-${tag}`}
                          className="rounded-md bg-[#910000]/10 px-2 py-0.5 text-[11px] font-medium text-[#910000]"
                        >
                          {tag}
                        </span>
                      ))}
                      {demoTags.map((tag) => (
                        <span
                          key={`d-${tag}`}
                          className="rounded-md bg-[#2b2b2b]/10 px-2 py-0.5 text-[11px] font-medium text-[#2b2b2b]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">
                    {msg.content}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
