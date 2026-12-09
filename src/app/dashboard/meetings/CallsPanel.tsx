import { memberCalls, type CallKind } from "@/lib/calls";
import { MemberCalls } from "./MeetingsClient";

/** The calls for one pitch competition or class (or all of a member's support requests), shown on that page. Nothing if there are none. */
export default async function CallsPanel({ userId, kind, refId, title, intro, empty }: { userId: number; kind: CallKind; refId?: number; title: string; intro?: string; empty?: string }) {
  const calls = await memberCalls(userId, { kind, refId });
  if (calls.length === 0 && !empty) return null;
  return (
    <section id={`${kind}-call`} className="hth-card scroll-mt-6 p-6" aria-label={title}>
      <h2 className="mb-4 text-3xl text-gray-900">{title}</h2>
      {intro && <p className="mb-4 text-gray-800">{intro}</p>}
      {calls.length === 0 && <p className="rounded-lg border border-dashed border-gray-300 p-5 text-sm text-[#606060]">{empty}</p>}
      <MemberCalls calls={calls} showContext={refId == null} />
    </section>
  );
}
