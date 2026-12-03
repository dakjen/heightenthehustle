"use client";

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000]">
      Print or save as PDF
    </button>
  );
}
