import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { certificateFor } from "@/lib/learning";

export const dynamic = "force-dynamic";

/** Sends a member who has finished the course to their certificate (issuing it the first time). */
export default async function CourseCertificatePage({ params }: { params: Promise<{ classId: string }> }) {
  const user = await requireUser();
  const classId = Number((await params).classId);
  if (!Number.isInteger(classId) || classId <= 0) notFound();
  const certificate = await certificateFor(user.id, classId);
  redirect(certificate ? `/certificate/${certificate.code}` : `/dashboard/hth-class/${classId}`);
}
