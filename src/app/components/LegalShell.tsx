import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";

/** Frame for the public text pages (privacy, terms). */
export default function LegalShell({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f6f6f6] flex flex-col">
      <div className="hth-accent-bar rounded-none" />
      <header className="mx-auto w-full max-w-3xl flex items-center justify-between px-4 sm:px-6 py-4">
        <Link href="/" className="text-[#606060] hover:text-[#910000] text-sm font-medium py-2">← Home</Link>
        <Link href="/"><Image src="/hthlogo.png" alt="Heighten The Hustle" width={120} height={40} className="h-14 w-auto" /></Link>
      </header>
      <main className="flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 pb-16">
        <div className="hth-card p-6 sm:p-10">
          <h1 className="text-5xl text-gray-900">{title}</h1>
          <p className="mt-2 text-sm text-[#606060]">Last updated {updated}</p>
          <div className="hth-prose mt-8">{children}</div>
        </div>
      </main>
      <footer className="mx-auto w-full max-w-3xl px-4 sm:px-6 pb-8 text-sm text-[#606060] flex gap-6">
        <Link href="/privacy" className="py-2 hover:text-[#910000]">Privacy</Link>
        <Link href="/terms" className="py-2 hover:text-[#910000]">Terms</Link>
        <Link href="/login" className="py-2 hover:text-[#910000]">Login</Link>
      </footer>
    </div>
  );
}
