import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses, pitchCompetitionEvents, users } from "@/db/schema";
import { isStaff, requireUser } from "@/lib/auth";
import { PHASE_LABEL, dateTime, eventDate, eventTitle, photosOpenFor, pitchPhase } from "@/lib/pitch";
import { myApplication, photosFor, questionsFor, settingsFor, tookPart } from "@/lib/pitch-data";
import { ApplyForm, DeckForm, PhotoForm } from "../PitchForms";
import CallsPanel from "@/app/dashboard/meetings/CallsPanel";

export const dynamic = "force-dynamic";

function Card({ title, children, tone }: { title: string; children: React.ReactNode; tone?: "good" }) {
  return (
    <section className={`hth-card p-6 ${tone === "good" ? "border-l-4 !border-l-green-700" : ""}`}>
      <h2 className="text-3xl text-gray-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default async function MemberPitchEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const user = await requireUser();
  const id = Number((await params).eventId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [event] = await db.select().from(pitchCompetitionEvents).where(eq(pitchCompetitionEvents.id, id));
  if (!event) notFound();

  const [settings, application, part] = await Promise.all([settingsFor(id), myApplication(id, user.id), tookPart(id, user.id)]);
  const phase = pitchPhase(event, settings);
  // Drafts are for the team only. A past competition is for the people who were in it.
  if (!isStaff(user) && ((phase === "draft" && !application) || (phase === "past" && !part))) notFound();

  const chosen = application?.status === "accepted";
  // Photos open on the day of the competition and stay open afterward.
  const photosOpen = photosOpenFor(event) && part;
  const canApply = phase === "open" && (!application || application.status === "submitted");

  const [questions, myBusinesses, account, allPhotos] = await Promise.all([
    canApply ? questionsFor(id) : Promise.resolve([]),
    canApply ? db.select().from(businesses).where(and(eq(businesses.userId, user.id), eq(businesses.isArchived, false))) : Promise.resolve([]),
    canApply ? db.query.users.findFirst({ where: eq(users.id, user.id), columns: { businessName: true } }) : Promise.resolve(undefined),
    photosOpen ? photosFor(id) : Promise.resolve([]),
  ]);
  const myPhotos = allPhotos.filter((p) => p.userId === user.id);

  return (
    <div className="space-y-8 p-6">
      <Link href="/dashboard/pitch-competition" className="inline-block py-1 text-sm font-semibold text-[#910000] hover:underline">← Pitch Competition</Link>

      <header>
        <span className="rounded-full bg-gray-200 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-gray-800">{PHASE_LABEL[phase]}</span>
        <h1 className="mt-3 text-5xl leading-none text-gray-900">{eventTitle(event.name)}</h1>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div><dt className="text-xs font-semibold uppercase tracking-wider text-[#606060]">When</dt><dd className="text-gray-900">{eventDate(event.startDate)}{settings?.eventTime ? `, ${settings.eventTime}` : ""}</dd></div>
          <div><dt className="text-xs font-semibold uppercase tracking-wider text-[#606060]">Where</dt><dd className="text-gray-900">{settings?.location || "To be announced"}</dd></div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#606060]">Applications</dt>
            <dd className="text-gray-900">
              {phase === "open" && (settings?.applicationsCloseAt ? `Open until ${dateTime(settings.applicationsCloseAt)}` : "Open now")}
              {phase === "upcoming" && (settings?.applicationsOpenAt ? `Open ${dateTime(settings.applicationsOpenAt)}` : "Not open yet")}
              {(phase === "closed" || phase === "past") && "Closed"}
              {phase === "draft" && "Not open yet"}
            </dd>
          </div>
        </dl>
        {event.description && <p className="mt-4 max-w-3xl whitespace-pre-wrap text-gray-800">{event.description}</p>}
      </header>

      {chosen && <CallsPanel userId={user.id} kind="pitch" refId={id} title="Your prep call with the team" />}

      {chosen && (
        <Card title="You've been chosen to pitch" tone="good">
          <p className="text-gray-800">Congratulations. <strong>{application.businessName}</strong> is pitching at this competition. Everything you need is on this page.</p>
        </Card>
      )}

      {chosen && (
        <Card title="Schedule for the day">
          {settings?.schedule?.trim()
            ? <div className="whitespace-pre-wrap rounded-lg bg-[#f6f6f6] p-4 text-gray-900">{settings.schedule}</div>
            : <p className="text-[#606060]">The schedule isn&apos;t posted yet. We&apos;ll email it to you and it will show here.</p>}
        </Card>
      )}

      {chosen && (
        <Card title="Final pitch deck">
          {application.deckSubmittedAt ? (
            <div className="space-y-2">
              <p className="text-gray-900">
                Submitted {dateTime(application.deckSubmittedAt)}:{" "}
                <a href={`/api/pitch/files/${application.id}?deck=1`} className="font-semibold text-[#910000] underline">{application.deckFileName ?? "your deck"}</a>
              </p>
              <p className="text-sm text-[#606060]">This is your final deck for the day. It can&apos;t be changed. If something is seriously wrong with the file, message our team.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-gray-800">
                Upload the pitch deck you will present. {settings?.deckDueAt ? <strong>It is due {dateTime(settings.deckDueAt)}. </strong> : null}
                You submit it <strong>once</strong>. After you submit, it is final and you can&apos;t edit or replace it, so upload the finished version.
              </p>
              <DeckForm eventId={id} />
            </div>
          )}
        </Card>
      )}

      {chosen && (
        <Card title="Talk to the team">
          <p className="text-gray-800">Questions about your pitch, the day, or anything you need to send us?</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/dashboard/messages" className="rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white hover:bg-[#7a0000]">Message the team</Link>
            <Link href="/dashboard/documents" className="rounded-lg border-2 border-[#910000] px-5 py-2.5 font-semibold text-[#910000] hover:bg-[#910000] hover:text-white">Send us a document</Link>
          </div>
        </Card>
      )}

      {canApply && (
        <Card title={application ? "Your application" : "Apply now"}>
          {application && <p className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">We have your application from {eventDate(application.submittedAt)}. You can update it until applications close.</p>}
          {settings?.applicationIntro && <p className="mb-6 whitespace-pre-wrap text-gray-800">{settings.applicationIntro}</p>}
          <ApplyForm
            eventId={id}
            isUpdate={Boolean(application)}
            accountBusinessName={account?.businessName || user.name}
            answers={application?.answers ?? {}}
            existingFiles={Object.fromEntries((application?.files ?? []).filter((f) => f.questionId).map((f) => [String(f.questionId), f.fileName]))}
            questions={questions.map((q) => ({ id: q.id, label: q.label, help: q.help, type: q.type, options: q.options ?? [], required: q.required }))}
            businesses={myBusinesses.map((b) => ({
              id: b.id,
              name: b.businessName,
              facts: [
                { label: "Business", value: b.businessName },
                { label: "Owner", value: b.ownerName },
                { label: "Industry", value: b.businessIndustry },
                { label: "Type", value: b.businessType },
                { label: "Location", value: [b.city, b.state].filter(Boolean).join(", ") },
                { label: "Website", value: b.website ?? "" },
                { label: "Phone", value: b.phone ?? "" },
              ],
            }))}
          />
        </Card>
      )}

      {!canApply && application && !chosen && (
        <Card title="Your application">
          <p className="text-gray-800">We received your application for <strong>{application.businessName}</strong> on {eventDate(application.submittedAt)}. Our team reviews every application after they close, and we&apos;ll email you if you are chosen to pitch.</p>
        </Card>
      )}

      {application && !chosen && application.status !== "declined" && (
        <CallsPanel
          userId={user.id}
          kind="review"
          refId={id}
          title="Schedule your application review meeting"
          intro="Next step: book a 15-minute call with Brittni and Dakotah to go over your application."
          empty="No meeting times are open yet. We'll notify you here and by email as soon as they are, and you can book one on this page."
        />
      )}

      {!application && phase === "upcoming" && (
        <Card title="Applications aren't open yet">
          <p className="text-gray-800">{settings?.applicationsOpenAt ? `You can apply here starting ${dateTime(settings.applicationsOpenAt)}.` : "We'll open applications soon. Check back here."}</p>
        </Card>
      )}

      {!application && phase === "closed" && (
        <Card title="Applications are closed">
          <p className="text-gray-800">This competition is no longer taking applications. Keep an eye out for the next one.</p>
        </Card>
      )}

      {photosOpen && (
        <Card title="Upload your photos here">
          <p className="mb-4 text-gray-800">Took pictures at the competition? Add them here so we can share the day. Only upload photos you took or have permission to share.</p>
          <PhotoForm eventId={id} />
          {myPhotos.length > 0 && (
            <>
              <h3 className="mb-3 mt-8 text-xl text-gray-900">Photos you&apos;ve added ({myPhotos.length})</h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {myPhotos.map((p) => (
                  <li key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
                    <Image src={p.url} alt={`Your photo: ${p.fileName}`} fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" className="object-cover" />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
