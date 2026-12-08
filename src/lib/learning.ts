/**
 * Lesson quizzes and completion certificates.
 * Reads are fail-soft: if the tables are not there yet (db:apply not run),
 * lessons behave exactly as they did before quizzes existed.
 */
import { randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, enrollments, lessonProgress, lessonQuizzes, lessons, quizResults, users, type Certificate, type QuizQuestion, type QuizResult } from "@/db/schema";

/** Right answers needed to pass: all but one, and never fewer than one. A 3-question quiz passes at 2. */
export function passMark(total: number): number {
  return Math.max(1, total - 1);
}

export async function quizFor(lessonId: number): Promise<QuizQuestion[] | null> {
  try {
    const [row] = await db.select().from(lessonQuizzes).where(eq(lessonQuizzes.lessonId, lessonId));
    return row && Array.isArray(row.questions) && row.questions.length > 0 ? row.questions : null;
  } catch (error) {
    console.warn("Quiz could not be read (has db:apply been run?):", error);
    return null;
  }
}

export async function quizResultFor(userId: number, lessonId: number): Promise<QuizResult | null> {
  try {
    const [row] = await db.select().from(quizResults).where(and(eq(quizResults.userId, userId), eq(quizResults.lessonId, lessonId)));
    return row ?? null;
  } catch {
    return null;
  }
}

/** Certificate numbers look like HTH-7K2M-9QXD. No 0/O/1/I, so they can be read out loud. */
function newCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(8);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `HTH-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

/**
 * The member's certificate for a course, issuing it if they have finished
 * every published lesson and don't have one yet. Null when not finished.
 */
export async function certificateFor(userId: number, classId: number): Promise<Certificate | null> {
  try {
    const [existing] = await db.select().from(certificates).where(and(eq(certificates.userId, userId), eq(certificates.classId, classId)));
    if (existing) return existing;

    const enrolled = await db.query.enrollments.findFirst({
      where: and(eq(enrollments.userId, userId), eq(enrollments.classId, classId), inArray(enrollments.status, ["enrolled", "completed"])),
      columns: { id: true },
    });
    if (!enrolled) return null;
    const [course] = await db.select({ title: classes.title, isPublished: classes.isPublished }).from(classes).where(eq(classes.id, classId));
    if (!course?.isPublished) return null;
    const all = await db.select({ id: lessons.id }).from(lessons).where(and(eq(lessons.classId, classId), eq(lessons.isPublished, true)));
    if (all.length === 0) return null;
    const done = await db.select({ id: lessonProgress.id }).from(lessonProgress).where(and(eq(lessonProgress.userId, userId), inArray(lessonProgress.lessonId, all.map((l) => l.id))));
    if (done.length < all.length) return null;

    const [me] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId));
    if (!me) return null;
    const [issued] = await db.insert(certificates)
      .values({ userId, classId, code: newCode(), recipientName: me.name.trim(), courseTitle: course.title, lessonCount: all.length })
      .onConflictDoNothing()
      .returning();
    if (issued) return issued;
    const [again] = await db.select().from(certificates).where(and(eq(certificates.userId, userId), eq(certificates.classId, classId)));
    return again ?? null;
  } catch (error) {
    console.warn("Certificate could not be read or issued (has db:apply been run?):", error);
    return null;
  }
}

export async function certificateByCode(code: string): Promise<Certificate | null> {
  try {
    const [row] = await db.select().from(certificates).where(eq(certificates.code, code));
    return row ?? null;
  } catch {
    return null;
  }
}

/** Certificates a member has earned, keyed by course id. */
export async function certificatesOf(userId: number): Promise<Map<number, Certificate>> {
  try {
    const rows = await db.select().from(certificates).where(eq(certificates.userId, userId));
    return new Map(rows.map((r) => [r.classId, r]));
  } catch {
    return new Map();
  }
}
