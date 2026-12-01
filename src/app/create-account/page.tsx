import type { Metadata } from "next";
import { getPitchEventOptions } from "@/app/dashboard/intake-form/actions";
import CreateAccountForm from "./CreateAccountForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Request an account",
  description: "Request access to the Heighten The Hustle member portal. Our team reviews every request and emails you when you are approved.",
  alternates: { canonical: "/create-account" },
};

export default async function CreateAccountPage() {
  const pitchEvents = await getPitchEventOptions();
  return <CreateAccountForm pitchEvents={pitchEvents} />;
}
