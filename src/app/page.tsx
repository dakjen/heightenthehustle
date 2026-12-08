import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const features = [
  { title: 'Classes', text: 'Take the Heighten The Hustle curriculum online: lessons, videos and homework, at your own pace or with your cohort.' },
  { title: 'Funding & resources', text: 'Grants, capital opportunities and tools our team gathers for members, in one place.' },
  { title: 'Your business profile', text: 'Keep the details of each business you run on file so our team knows how to help.' },
  { title: 'Direct line to the team', text: 'Message us or ask for support. You get an email whenever someone replies.' },
  { title: 'Your documents', text: 'Store the paperwork you need for applications and find it again when it counts.' },
  { title: 'Pitch competition', text: 'Sign up for HTH pitch events and build toward your business plan pitch.' },
];

const steps = [
  { n: '1', title: 'Request an account', text: 'Tell us who you are and a little about your business. It takes a few minutes.' },
  { n: '2', title: 'Our team reviews it', text: 'A person on the Heighten The Hustle team looks at every request. Nobody gets in automatically.' },
  { n: '3', title: 'Get approved and sign in', text: 'We email you when you are approved. After that, your login works.' },
];

const SITE = 'https://portal.heightenthehustle.net';
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE}/#org`,
      name: 'Heighten The Hustle',
      url: SITE,
      logo: `${SITE}/icon-512.png`,
      description: 'A Project Community Capital program for small business owners: classes, funding, tools and a team in your corner.',
      parentOrganization: { '@type': 'Organization', name: 'Project Community Capital' },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#site`,
      url: SITE,
      name: 'Heighten The Hustle Member Portal',
      publisher: { '@id': `${SITE}/#org` },
    },
  ],
};

const primaryBtn =
  'inline-block text-center px-6 py-3 bg-[#910000] text-white font-semibold rounded-lg shadow-md hover:bg-[#7a0000] hover:shadow-lg transition-all';
const outlineBtn =
  'inline-block text-center px-6 py-3 font-semibold rounded-lg border-2 transition-all';

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-[#171717]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Top bar */}
      <header className="sticky top-0 z-40 bg-[#2b2b2b]/95 backdrop-blur text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" aria-label="Heighten The Hustle home" className="flex items-center gap-3 shrink-0">
            <Image src="/hthlogo.svg" alt="" width={64} height={80} priority className="h-14 w-auto scale-125" />
            <span className="hidden sm:inline font-[family-name:var(--font-bebas-neue)] text-xl tracking-wide leading-none">
              Heighten The Hustle
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm text-gray-200">
            <a href="#about" className="py-3 hover:text-white">About</a>
            <a href="#inside" className="py-3 hover:text-white">What&apos;s inside</a>
            <a href="#join" className="py-3 hover:text-white">How to join</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="px-3 sm:px-4 py-2.5 text-sm font-semibold rounded-lg hover:bg-white/10 transition-colors">
              Login
            </Link>
            <Link
              href="/create-account"
              className="px-3 sm:px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#910000] hover:bg-[#7a0000] transition-colors"
            >
              Request an account
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative bg-[#2b2b2b] text-white overflow-hidden">
        <Image
          src="/hero.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[center_20%] opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#2b2b2b] via-[#2b2b2b]/85 to-[#2b2b2b]/20" />
        <div className="absolute inset-0 hth-stripes" />
        <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-[#910000] opacity-40 blur-3xl" />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 lg:py-32">
          <p className="text-[#ff8a8a] uppercase tracking-[0.3em] text-xs font-semibold mb-4 hth-fade-up">
            Member Portal
          </p>
          <h1 className="text-6xl sm:text-7xl lg:text-8xl leading-[0.9] hth-fade-up hth-fade-up-delay-1">
            Elevate your <span className="text-[#ff5c5c]">hustle.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-gray-100 hth-fade-up hth-fade-up-delay-2">
            Heighten The Hustle helps small business owners grow, with classes, funding, tools and a team in your corner. This portal is where members do the work.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 hth-fade-up hth-fade-up-delay-3">
            <Link href="/create-account" className={primaryBtn}>
              Request an account
            </Link>
            <Link href="/login" className={`${outlineBtn} border-white text-white hover:bg-white hover:text-[#2b2b2b]`}>
              Member login
            </Link>
          </div>
          <p className="mt-4 text-sm text-gray-300 hth-fade-up hth-fade-up-delay-3">
            Accounts are approved by our team before you can sign in.
          </p>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div>
            <p className="text-[#910000] uppercase tracking-[0.3em] text-xs font-semibold mb-3">Who we are</p>
            <h2 className="text-4xl lg:text-5xl leading-none mb-5">A program built for people already doing the work</h2>
            <p className="text-lg text-[#4b4b4b] mb-4">
              Heighten The Hustle is a Project Community Capital program for small business owners. We pair a business curriculum with funding opportunities, practical tools and a team you can reach.
            </p>
            <p className="text-lg text-[#4b4b4b]">
              The portal is the members&apos; home base. It is where you take your classes, keep your business information current, find resources and talk with us.
            </p>
            <div className="mt-6 hth-accent-bar w-32" />
          </div>
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden shadow-xl bg-[#2b2b2b]">
            <Image
              src="/about.jpg"
              alt="A business owner smiling while working on a laptop"
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      {/* What's inside */}
      <section id="inside" className="scroll-mt-16 bg-[#f6f6f6]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 lg:py-24">
          <p className="text-[#910000] uppercase tracking-[0.3em] text-xs font-semibold mb-3">What&apos;s inside</p>
          <h2 className="text-4xl lg:text-5xl leading-none mb-10">What members get in the portal</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => (
              <div key={f.title} className="hth-card p-6">
                <div className="h-1 w-10 bg-[#910000] rounded mb-4" />
                <h3 className="text-2xl mb-2">{f.title}</h3>
                <p className="text-[#4b4b4b]">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How to join */}
      <section id="join" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 lg:py-24">
          <p className="text-[#910000] uppercase tracking-[0.3em] text-xs font-semibold mb-3">How to join</p>
          <h2 className="text-4xl lg:text-5xl leading-none mb-4">Access is by approval</h2>
          <p className="max-w-2xl text-lg text-[#4b4b4b] mb-10">
            The portal is for approved members only. You request an account, and you can sign in once someone from our team lets you in.
          </p>
          <ol className="grid md:grid-cols-3 gap-5">
            {steps.map((s) => (
              <li key={s.n} className="rounded-2xl border border-[#e8e8e8] p-6">
                <div className="h-11 w-11 rounded-full bg-[#910000] text-white flex items-center justify-center font-[family-name:var(--font-bebas-neue)] text-2xl mb-4">
                  {s.n}
                </div>
                <h3 className="text-2xl mb-2">{s.title}</h3>
                <p className="text-[#4b4b4b]">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="relative bg-[#910000] text-white overflow-hidden">
        <div className="absolute inset-0 hth-stripes" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-14 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <h2 className="text-4xl lg:text-5xl leading-none mb-2">Ready to get started?</h2>
            <p className="text-lg text-white/90">Request your account today. Already approved? Sign in.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              href="/create-account"
              className="inline-block text-center px-6 py-3 bg-white text-[#910000] font-semibold rounded-lg shadow-md hover:bg-[#f6e9e9] transition-all"
            >
              Request an account
            </Link>
            <Link href="/login" className={`${outlineBtn} border-white text-white hover:bg-white hover:text-[#910000]`}>
              Member login
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#2b2b2b] text-gray-300">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-sm">
          <div className="flex items-center gap-3">
            <Image src="/hthlogo.svg" alt="" width={36} height={36} className="h-9 w-9" />
            <span>Heighten The Hustle, a Project Community Capital program</span>
          </div>
          <div className="flex flex-wrap gap-x-6">
            <Link href="/privacy" className="py-3 hover:text-white">Privacy</Link>
            <Link href="/terms" className="py-3 hover:text-white">Terms</Link>
            <Link href="/login" className="py-3 hover:text-white">Login</Link>
            <Link href="/create-account" className="py-3 hover:text-white">Request an account</Link>
            <Link href="/forgot-password" className="py-3 hover:text-white">Forgot password</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
