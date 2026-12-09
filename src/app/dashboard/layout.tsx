import { redirect } from "next/navigation";
import { partnersContactedBy } from "@/lib/partners";
import { getSession } from "@/app/login/actions";
import SidebarUserMenu from "@/app/components/SidebarUserMenu";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import SidebarNav, { type NavItem, type NavSection } from "@/app/components/SidebarNav";
import Image from "next/image";
import Link from "next/link";
import { getAllUserBusinesses } from "./businesses/actions";
import { getUnreadCount } from "./messages/actions";
import { unreadNotificationCount } from "@/lib/notifications";
// import AdminViewToggle from "./components/AdminViewToggle"; // New import
// import { headers, cookies } from "next/headers"; // New import for searchParams and cookies

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session || !session.user) {
    redirect("/login");
  }

  const businesses = await getAllUserBusinesses(session.user.id); // Fetch businesses
  // A partner's own login gets a page listing the members referred to them.
  const isPartnerContact = (await partnersContactedBy(session.user.id)).length > 0;
  const unreadMessages = await getUnreadCount();
  const unreadNotifications = await unreadNotificationCount(session.user);
  const isAdmin = session.user.role === 'admin';
  const isExternal = session.user.role === 'external';
  const canAccessAdminUsers = isAdmin || (session.user.role === 'internal' && session.user.canApproveRequests);
  const canAccessAdminClasses = isAdmin || (session.user.role === 'internal' && session.user.canManageClasses);
  const canAccessAdminBusinesses = isAdmin || (session.user.role === 'internal' && session.user.canManageBusinesses);
  // Anyone who is staff (admin, or a team member with any admin permission). Members never see admin tools.
  const isAdminArea = isAdmin || (session.user.role === 'internal' && (canAccessAdminUsers || canAccessAdminClasses || canAccessAdminBusinesses));

  // Same links and visibility rules as before, just built as data so the
  // client-side nav can highlight the current page.
  const items: NavItem[] = [
    { href: "/dashboard", label: "Home" },
    { href: "/dashboard/resources", label: "Resources" },
    { href: "/dashboard/messages", label: "Messages", badge: unreadMessages },
    ...(isExternal ? [{ href: "/dashboard/businesses", label: "Businesses" }] : []),
    ...(isExternal
      ? businesses.map((b) => ({ href: `/dashboard/businesses/${b.id}`, label: b.businessName, sub: true }))
      : []),
    ...(isExternal ? [{ href: "/dashboard/support", label: "Get Support" }] : []),
    ...(isExternal ? [{ href: "/dashboard/meetings", label: "Calls" }] : []),
    ...(isExternal ? [{ href: "/dashboard/documents", label: "My Documents" }] : []),
    ...(isExternal ? [{ href: "/dashboard/hth-class", label: "HTH Class" }] : []),
    ...(isExternal ? [{ href: "/dashboard/pitch-competition", label: "Pitch Competition" }] : []),
    ...(isExternal ? [{ href: "/dashboard/intake-form", label: "Intake" }] : []),
    ...(isPartnerContact ? [{ href: "/dashboard/partner-referrals", label: "Your Referrals" }] : []),
  ];

  // Staff navigation, grouped so "Admin Tools" doesn't become a junk drawer.
  const sections: NavSection[] = [
    {
      label: "Education",
      items: [
        ...(canAccessAdminClasses ? [{ href: "/dashboard/admin/hth-class", label: "Courses & Lessons" }] : []),
        ...(canAccessAdminClasses ? [{ href: "/dashboard/admin/hth-class/cohorts", label: "Cohorts & Waitlist" }] : []),
      ],
    },
    {
      label: "Team Tools",
      items: [
        ...(isAdminArea ? [{ href: "/dashboard/admin/support", label: "Support Requests" }] : []),
        ...(isAdminArea ? [{ href: "/dashboard/admin/meetings", label: "Calls" }] : []),
        ...(isAdminArea ? [{ href: "/dashboard/admin/calendar", label: "Calendar" }] : []),
        ...(isAdminArea ? [{ href: "/dashboard/admin/documents", label: "Member Documents" }] : []),
        ...(isAdminArea ? [{ href: "/dashboard/admin/resources", label: "Manage Resources" }] : []),
        ...(isAdminArea ? [{ href: "/dashboard/admin/partners", label: "Partners & Referrals" }] : []),
      ],
    },
    {
      label: "Admin Tools",
      pinBottom: true,
      items: [
        ...(canAccessAdminUsers ? [{ href: "/dashboard/admin/users", label: "Users & Approvals" }] : []),
        ...(canAccessAdminBusinesses ? [{ href: "/dashboard/admin/businesses/manage", label: "Businesses" }] : []),
        ...(isAdmin ? [{ href: "/dashboard/admin/intake-forms", label: "Intake Forms" }] : []),
        ...(isAdmin ? [{ href: "/dashboard/admin/pitch-competition", label: "Pitch Competition" }] : []),
      ],
    },
  ].filter((s) => s.items.length > 0);

  const roleLabel = isAdmin ? "Admin" : session.user.role === 'internal' ? "Team" : "Member";
  // The session cookie can be stale after a photo change, so read the current headshot.
  const me = await db.query.users.findFirst({ where: eq(users.id, session.user.id), columns: { profilePhotoUrl: true } });
  const profilePhotoUrl = me?.profilePhotoUrl ?? session.user.profilePhotoUrl ?? null;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#f6f6f6]">
      {/* Sidebar */}
      <aside className="h-full w-64 shrink-0 bg-[#2b2b2b] text-white flex flex-col">
        <div className="hth-accent-bar rounded-none" />
        <div className="p-5 pb-4 border-b border-white/10">
          <Link href="/" className="block">
            <Image src="/hthlogo.svg" alt="Heighten The Hustle" width={180} height={180} priority />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <SidebarNav items={items} sections={sections} />
        </div>

        {/* Admin View Toggle */}
        {/* <AdminViewToggle isAdmin={isAdmin} /> */}

        <div className="p-3 border-t border-white/10">
          <SidebarUserMenu name={session.user.name || session.user.email} roleLabel={roleLabel} photoUrl={profilePhotoUrl} />
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden flex flex-col text-gray-900 p-6 lg:p-10">
        <div className="-mt-2 mb-2 flex shrink-0 justify-end lg:-mt-5">
          <Link
            href="/dashboard/notifications"
            aria-label={unreadNotifications ? `Notifications, ${unreadNotifications} new` : "Notifications"}
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white text-[#2b2b2b] shadow-sm transition-colors hover:border-[#910000] hover:text-[#910000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#910000]"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unreadNotifications > 0 && (
              <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#910000] px-1.5 text-center text-xs font-bold leading-5 text-white">
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </span>
            )}
          </Link>
        </div>
        {children}
      </main>
    </div>
  );
}
