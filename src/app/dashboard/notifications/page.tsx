import { isStaff, requireUser } from "@/lib/auth";
import { notificationFeed } from "@/lib/notifications";
import { AnnouncementForm, Feed } from "./NotificationsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const staff = isStaff(user);
  const items = await notificationFeed(user);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#910000]">What&apos;s new</p>
        <h1 className="text-5xl leading-none text-gray-900">Notifications</h1>
        <p className="mt-2 text-[#606060]">Announcements from the Heighten The Hustle team, and updates about your account.</p>
      </header>

      {staff && (
        <section aria-labelledby="post-heading" className="hth-card p-6">
          <h2 id="post-heading" className="mb-1 text-3xl text-gray-900">Post an announcement</h2>
          <p className="mb-5 text-sm text-[#606060]">It shows on this page for the people you choose, with a red count on their bell.</p>
          <AnnouncementForm />
        </section>
      )}

      <section aria-label="Notifications">
        <Feed items={items} canDelete={staff} />
      </section>
    </div>
  );
}
