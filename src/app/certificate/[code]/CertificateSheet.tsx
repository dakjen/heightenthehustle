import Image from "next/image";

/** The certificate itself: one landscape letter page. Sizes are in cqw so it scales with its width. */
export default function CertificateSheet({ name, course, lessons, issued, code }: { name: string; course: string; lessons: number; issued: string; code: string }) {
  return (
    <div className="cert-sheet relative mx-auto aspect-[11/8.5] w-full max-w-5xl overflow-hidden rounded-sm bg-white text-[#171717] shadow-2xl">
      {/* Frame */}
      <div className="absolute inset-[2.2cqw] border-[0.45cqw] border-[#910000]" />
      <div className="absolute inset-[3.1cqw] border-[0.12cqw] border-[#2b2b2b]" />
      <div className="absolute left-0 top-0 h-[1.1cqw] w-full bg-[#2b2b2b]" />
      <div className="absolute bottom-0 left-0 h-[1.1cqw] w-full bg-[#2b2b2b]" />

      <div className="absolute inset-[5cqw] flex flex-col items-center text-center">
          <div className="flex flex-1 flex-col items-center justify-center pb-[1.5cqw]">
        <Image src="/icon-512.png" alt="" width={512} height={512} priority className="h-[11cqw] w-[11cqw]" />
        <p className="mt-[0.6cqw] text-[1.25cqw] font-bold uppercase tracking-[0.45em] text-[#2b2b2b]">Heighten The Hustle</p>

        <h1 className="mt-[1.6cqw] text-[7.4cqw] leading-none tracking-wide text-[#171717]">Certificate of Completion</h1>
        <div className="mt-[1.2cqw] h-[0.3cqw] w-[14cqw] bg-[#910000]" />

        <p className="mt-[2.8cqw] text-[1.8cqw] text-[#4b4b4b]">This certifies that</p>
        <p className="mt-[0.8cqw] max-w-[78cqw] font-[family-name:var(--font-bebas-neue)] text-[6.8cqw] leading-none tracking-wide text-[#910000]">{name}</p>
        <div className="mt-[0.9cqw] h-[0.1cqw] w-[56cqw] bg-[#2b2b2b]" />

        <p className="mt-[2.2cqw] text-[1.8cqw] text-[#4b4b4b]">has completed all {lessons} lessons of</p>
        <p className="mt-[0.6cqw] max-w-[80cqw] text-[3.3cqw] font-bold leading-tight text-[#171717]">{course}</p>

          </div>
        <div className="grid w-full grid-cols-3 items-end gap-[2cqw] text-[1.15cqw] text-[#4b4b4b]">
          <div className="text-left">
            <p className="text-[1.5cqw] font-bold text-[#171717]">{issued}</p>
            <p className="mt-[0.3cqw] border-t-[0.1cqw] border-[#2b2b2b] pt-[0.4cqw] uppercase tracking-[0.2em]">Date completed</p>
          </div>
          <p className="pb-[0.2cqw] leading-snug">Heighten The Hustle<br />A Project Community Capital program</p>
          <div className="text-right">
            <p className="text-[1.5cqw] font-bold text-[#171717]">{code}</p>
            <p className="mt-[0.3cqw] border-t-[0.1cqw] border-[#2b2b2b] pt-[0.4cqw] uppercase tracking-[0.2em]">Certificate number</p>
          </div>
        </div>
      </div>
    </div>
  );
}
