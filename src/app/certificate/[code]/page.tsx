import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isStaff, requireUser } from "@/lib/auth";
import { certificateByCode } from "@/lib/learning";
import PrintButton from "./PrintButton";
import CertificateSheet from "./CertificateSheet";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Certificate of Completion", robots: { index: false, follow: false } };

/**
 * A member's certificate, laid out as one landscape letter page.
 * Sizes inside the sheet are in cqw (percent of the sheet's width), so it
 * looks the same on a phone, a laptop and on paper.
 */
export default async function CertificatePage({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const code = decodeURIComponent((await params).code).toUpperCase();
  if (!/^HTH-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) notFound();
  const certificate = await certificateByCode(code);
  // Only the person who earned it, or the team.
  if (!certificate || (certificate.userId !== user.id && !isStaff(user))) notFound();

  const issued = new Date(certificate.issuedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  const course = certificate.courseTitle.replace(/\s+—\s+.*$/, "");

  return (
    <div className="min-h-screen bg-[#e9e9e9] print:bg-white">
      <style>{`
        @page { size: 11in 8.5in; margin: 0; }
        @media print {
          html, body { background: #fff !important; }
          .cert-sheet { width: 11in !important; height: 8.5in !important; max-width: none !important; box-shadow: none !important; margin: 0 !important; border-radius: 0 !important; }
        }
        .cert-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; container-type: inline-size; }
      `}</style>

      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <Link href={`/dashboard/hth-class/${certificate.classId}`} className="py-2 text-sm font-semibold text-[#910000] hover:underline">← Back to the course</Link>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <p className="text-sm text-gray-700">To save it, choose &ldquo;Save as PDF&rdquo; in the print window. Use landscape.</p>
          <PrintButton />
        </div>
      </div>

      <main className="px-4 pb-10 print:p-0">
        <CertificateSheet name={certificate.recipientName} course={course} lessons={certificate.lessonCount} issued={issued} code={certificate.code} />
      </main>
    </div>
  );
}
