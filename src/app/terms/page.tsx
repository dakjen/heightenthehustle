import type { Metadata } from "next";
import LegalShell from "@/app/components/LegalShell";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms for using the Heighten The Hustle member portal.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalShell title="Terms of use" updated="December 1, 2026">
      <p>
        These terms cover the Heighten The Hustle member portal at portal.heightenthehustle.net, run by Heighten The Hustle, a Project Community Capital program. By requesting an account or using the portal, you agree to them.
      </p>

      <h2>Accounts are by approval</h2>
      <p>
        The portal is for approved members. Anyone may request an account, and our team reviews every request. We may approve or decline a request, and we may suspend or close an account that breaks these terms or is no longer part of the program.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give us accurate information and keep it current.</li>
        <li>Keep your password to yourself. You are responsible for what happens under your login.</li>
        <li>Tell us right away if you think someone else has used your account.</li>
      </ul>

      <h2>What you add to the portal</h2>
      <p>
        Business details, documents and messages you add remain yours. You give us permission to store and use them to run the program and support your business. Only upload things you have the right to share.
      </p>

      <h2>Program materials</h2>
      <p>
        Lessons, videos, worksheets and other course materials belong to Heighten The Hustle and its instructors. They are for your own use as a member. Please do not copy, resell or publish them.
      </p>

      <h2>Education, not professional advice</h2>
      <p>
        Classes and resources are for education. They are not legal, tax, accounting or financial advice. Talk to a qualified professional about your own situation. Funding opportunities listed in the portal are not guaranteed, and each has its own rules and decisions made by its funder.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Do not misuse the portal: no attempts to access other members&apos; information, disrupt the service, upload harmful files, or harass other members or our team.
      </p>

      <h2>Availability</h2>
      <p>
        We work to keep the portal running, but it is provided as is and may be unavailable at times. To the extent the law allows, Heighten The Hustle and Project Community Capital are not liable for losses that come from using the portal or relying on its content.
      </p>

      <h2>Leaving</h2>
      <p>
        The portal is free for members. You can stop using it at any time and ask us to close your account by messaging our team in the portal.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. We will change the date at the top when we do. See also our <a href="/privacy">privacy page</a>.</p>
    </LegalShell>
  );
}
