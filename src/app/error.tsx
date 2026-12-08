"use client";

import Link from "next/link";
import AuthShell from "@/app/components/AuthShell";
import { primaryButtonClass } from "@/app/components/form";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <AuthShell title="Something went wrong" subtitle="That didn't load. Your information is safe. Please try again.">
      <div className="space-y-3">
        <button type="button" onClick={reset} className={`${primaryButtonClass} w-full`}>Try again</button>
        <Link href="/" className="block w-full text-center px-6 py-3 font-semibold text-[#910000] rounded-lg border-2 border-[#910000] hover:bg-[#910000] hover:text-white transition-all">
          Go to the home page
        </Link>
      </div>
    </AuthShell>
  );
}
