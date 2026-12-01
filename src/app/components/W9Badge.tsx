import Link from "next/link";
import { W9_STATUS_LABEL, type W9Status } from "@/lib/document-rules";

const STYLE: Record<W9Status, string> = {
  verified: "bg-green-100 text-green-800",
  received: "bg-gray-100 text-gray-700",
  rejected: "bg-red-100 text-red-800",
  missing: "bg-amber-100 text-amber-900",
};

/** A member's W-9 standing, linking to their documents in the admin view. Status only; never the file. */
export default function W9Badge({ status, memberEmail }: { status: W9Status; memberEmail: string }) {
  return (
    <Link
      href={`/dashboard/admin/documents?q=${encodeURIComponent(memberEmail)}`}
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold hover:underline ${STYLE[status]}`}
    >
      {W9_STATUS_LABEL[status]}
    </Link>
  );
}
