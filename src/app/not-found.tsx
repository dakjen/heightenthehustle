import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/app/components/AuthShell";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <AuthShell title="Page not found" subtitle="That page doesn't exist or has moved.">
      <div className="space-y-3">
        <Link href="/" className="block w-full text-center px-6 py-3 bg-[#910000] text-white font-semibold rounded-lg shadow-md hover:bg-[#7a0000] transition-all">Go to the home page</Link>
        <Link href="/login" className="block w-full text-center px-6 py-3 font-semibold text-[#910000] rounded-lg border-2 border-[#910000] hover:bg-[#910000] hover:text-white transition-all">
          Member login
        </Link>
      </div>
    </AuthShell>
  );
}
