'use server';

import { db } from "@/db";
import { pitchCompetitionEvents, pitchSubmissions } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getSession } from "@/app/login/actions";
import { isStaff } from "@/lib/auth";
import { w9StatusFor } from "@/lib/documents";
import type { W9Status } from "@/lib/document-rules";

// Only what the pages show. A whole user row would carry the password hash to the browser.
const submitterColumns = { id: true, name: true, email: true } as const;

export async function createPitchCompetitionEvent(event: {
  name: string;
  description?: string;
  startDate?: Date;
  endDate?: Date;
}) {
  const session = await getSession();
  if (!session || !session.user || session.user.role !== 'admin') {
    throw new Error("Unauthorized: Only admins can create competition events.");
  }

  await db.insert(pitchCompetitionEvents).values({
    ...event,
    createdById: session.user.id,
  });

  revalidatePath("/dashboard/admin/pitch-competition");
}

export async function getPitchCompetitionEvents() {
  return await db.query.pitchCompetitionEvents.findMany({
    // Newest event first by event date; undated ones last.
    orderBy: (events, { desc, sql }) => [sql`${events.startDate} DESC NULLS LAST`, desc(events.createdAt)],
  });
}

export async function getPitchSubmissionsForEvent(eventId: number) {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return []; // staff only
  const submissions = await db.query.pitchSubmissions.findMany({
    where: eq(pitchSubmissions.competitionEventId, eventId),
    with: {
      user: { columns: submitterColumns },
    },
    orderBy: (submissions, { desc }) => [desc(submissions.submittedAt)],
  });
  // Prize money needs a W-9, so show each submitter's standing (status only, never the file).
  const w9 = await w9StatusFor([...new Set(submissions.map((s) => s.userId))]).catch((error) => {
    console.error("w9StatusFor failed (run `npm run db:apply`?):", error);
    return {} as Record<number, W9Status>;
  });
  return submissions.map((s) => ({ ...s, w9Status: w9[s.userId] ?? "missing" }));
}

export async function getSubmissionById(submissionId: number) {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return null; // staff only
  const submission = await db.query.pitchSubmissions.findFirst({
    where: eq(pitchSubmissions.id, submissionId),
    with: {
      user: { columns: submitterColumns },
    },
  });
  if (!submission) return null;
  const w9 = await w9StatusFor([submission.userId]).catch((error) => {
    console.error("w9StatusFor failed (run `npm run db:apply`?):", error);
    return {} as Record<number, W9Status>;
  });
  return { ...submission, w9Status: w9[submission.userId] ?? "missing" };
}