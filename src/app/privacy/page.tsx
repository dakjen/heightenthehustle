import type { Metadata } from "next";
import LegalShell from "@/app/components/LegalShell";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What the Heighten The Hustle member portal collects, why, and who can see it.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy" updated="December 1, 2026">
      <p>
        This page covers the Heighten The Hustle member portal at portal.heightenthehustle.net. Heighten The Hustle is a Project Community Capital program. We collect what we need to run the program and nothing for advertising.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>When you request an account:</strong> your name, phone number, email address, a password, your business name if you give one, and which pitch competition you took part in.</li>
        <li><strong>When you use the portal:</strong> the business details and intake answers you enter, documents you upload, messages and support requests you send to our team, and your class progress and homework.</li>
        <li><strong>Automatically:</strong> basic technical information any website receives, such as your IP address, which we use to limit abuse of the sign-in and request forms.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To review account requests and decide who is approved.</li>
        <li>To run classes, connect you with funding and resources, and support your business.</li>
        <li>To email you about your account: confirmations, approvals, password resets and replies to your messages.</li>
      </ul>
      <p>We do not sell your information and we do not use it for advertising.</p>

      <h2>Who can see it</h2>
      <p>
        The Heighten The Hustle team and Project Community Capital staff who run the program. Your password is stored in scrambled (hashed) form, so nobody on our team can read it.
      </p>
      <p>We rely on a small number of service providers to run the portal, and they process data on our behalf:</p>
      <ul>
        <li>Vercel, which hosts the site and stores uploaded files.</li>
        <li>Neon, which hosts the database.</li>
        <li>Brevo, which delivers our emails.</li>
      </ul>

      <h2>Cookies and tracking</h2>
      <p>
        The portal sets one cookie, which keeps you signed in. We do not use advertising cookies or third-party tracking, and there is no analytics tool on this site.
      </p>

      <h2>Your choices</h2>
      <p>
        You can update your details in the portal at any time. To get a copy of your information, correct it, or have your account and its data deleted, message our team in the portal or reply to any email we have sent you.
      </p>

      <h2>Changes</h2>
      <p>If we change how we handle your information, we will update this page and the date at the top.</p>
    </LegalShell>
  );
}
