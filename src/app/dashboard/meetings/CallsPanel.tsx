import { memberCalls, type CallKind } from "@/lib/calls";
import { MemberCalls } from "./MeetingsClient";

/** The calls for one pitch competition or class (or all of a member's support requests), shown on that page. Nothing if there are none. */
export default async function CallsPanel({ userId, kind, refId, title }: { userId: number; kind: CallKind; refId?: number; title: string }) {
  const calls = await memberCalls(userId, { kind, refId });
  if (calls.length === 0) return null;
  return (
    <section className="hth-card p-6" aria-label={title}>
      <h2 className="mb-4 text-3xl text-gray-900">{title}</h2>
      <MemberCalls calls={calls} showContext={refId == null} />
    </section>
  );
}
