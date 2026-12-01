import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { canAccessAdminArea, requireUser } from "@/lib/auth";
import { canViewSensitiveDocuments, hiddenKindsFor, w9StatusFor } from "@/lib/documents";
import { getAllDocuments } from "@/app/dashboard/documents/actions";
import { DOCUMENT_KINDS } from "@/app/dashboard/documents/constants";
import type { W9Status } from "@/lib/document-rules";
import DocumentsAdminClient from "./DocumentsAdminClient";

export const dynamic = "force-dynamic";

export default async function DocumentsAdminPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const user = await requireUser();
  if (!canAccessAdminArea(user)) redirect("/dashboard");
  const { q, status } = await searchParams;

  const [docs, members] = await Promise.all([
    getAllDocuments(),
    db.query.users.findMany({
      where: and(eq(users.role, "external"), eq(users.status, "approved")),
      columns: { id: true, name: true, email: true },
      orderBy: [users.name],
    }),
  ]);
  // Status only, never the file: every staff member can see who still owes a W-9.
  const w9 = await w9StatusFor(members.map((m) => m.id)).catch((error) => {
    console.error("w9StatusFor failed (run `npm run db:apply`?):", error);
    return {} as Record<number, W9Status>;
  });

  const hidden = hiddenKindsFor(user);
  return (
    <DocumentsAdminClient
      documents={docs}
      members={members}
      w9={w9}
      kinds={DOCUMENT_KINDS.filter((k) => !hidden.includes(k))}
      canSeeSensitive={canViewSensitiveDocuments(user)}
      initialQuery={typeof q === "string" ? q.slice(0, 200) : ""}
      initialStatus={status === "received" || status === "verified" || status === "rejected" ? status : ""}
    />
  );
}
