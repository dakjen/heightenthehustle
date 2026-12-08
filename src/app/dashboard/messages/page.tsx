import { redirect } from "next/navigation";
import { getSession } from "@/app/login/actions";
import {
  getAvailableDemographics,
  getAvailableLocations,
  getMassMessages,
  getMessageDirectory,
  getSerializedMessages,
} from "./actions";
import MessagesClientPage from "./MessagesClientPage";
import type { Demographic, Location } from "@/db/schema";
import type { MassMessageItem } from "./types";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ view?: string; to?: string }>;
}

export default async function MessagesPage({ searchParams }: PageProps) {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }

  const params = await searchParams;
  const user = session.user;
  const isAdmin = user.role === "admin";

  const [initialMessages, directory, adminExtras] = await Promise.all([
    getSerializedMessages(),
    getMessageDirectory(),
    isAdmin
      ? Promise.all([getMassMessages(), getAvailableLocations(), getAvailableDemographics()])
      : Promise.resolve<[MassMessageItem[], Location[], Demographic[]]>([[], [], []]),
  ]);

  const [initialMassMessages, initialLocations, initialDemographics] = adminExtras;

  const parsedTo = params.to ? parseInt(params.to, 10) : NaN;
  const initialRecipientId =
    !Number.isNaN(parsedTo) &&
    parsedTo !== user.id &&
    (directory.some((c) => c.id === parsedTo) ||
      initialMessages.some((m) => m.senderId === parsedTo || m.recipientId === parsedTo))
      ? parsedTo
      : null;

  const initialView = isAdmin && params.view === "broadcast" ? "broadcast" : "inbox";

  return (
    <MessagesClientPage
      currentUserId={user.id}
      currentUserRole={user.role}
      initialMessages={initialMessages}
      directory={directory}
      initialMassMessages={initialMassMessages}
      initialLocations={initialLocations}
      initialDemographics={initialDemographics}
      initialView={initialView}
      initialRecipientId={initialRecipientId}
    />
  );
}
