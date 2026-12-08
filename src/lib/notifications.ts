/**
 * In-portal notifications and announcements. Fail-soft: if the tables are not
 * there yet (db:apply not run), nothing is shown and nothing throws.
 */
import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { announcements, notificationSeen, notifications, users } from "@/db/schema";

export const AUDIENCES = ["everyone", "members", "team"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABEL: Record<string, string> = { everyone: "Everyone", members: "Members only", team: "Team only" };

type Who = { id: number; role: string };

export interface FeedItem {
  key: string;
  kind: "announcement" | "notification";
  id: number;
  title: string;
  body: string | null;
  href: string | null;
  from: string | null;
  audience: string | null;
  createdAt: string;
  isNew: boolean;
}

async function soft<T>(what: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.warn(`Notifications: could not ${what} (has db:apply been run?):`, error);
    return fallback;
  }
}

const audiencesFor = (who: Who) => (who.role === "external" ? ["everyone", "members"] : ["everyone", "team"]);

/** Put a notification on one or more people's Notifications page. Never throws. */
export async function notifyUser(userIds: number | (number | null | undefined)[], n: { title: string; body?: string | null; href?: string | null }): Promise<void> {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter((id): id is number => typeof id === "number" && id > 0))];
  if (!ids.length) return;
  await soft("save a notification", async () => {
    await db.insert(notifications).values(ids.map((userId) => ({ userId, title: n.title.slice(0, 200), body: n.body?.slice(0, 1000) || null, href: n.href || null })));
  }, undefined);
}

/** The same notification for every admin and every team member who can approve requests. Never throws. */
export async function notifyTeam(n: { title: string; body?: string | null; href?: string | null }): Promise<void> {
  const team = await soft("find the team", () => db.select({ id: users.id }).from(users).where(and(
    eq(users.status, "approved"),
    or(eq(users.role, "admin"), and(eq(users.role, "internal"), eq(users.canApproveRequests, true))),
  )), []);
  await notifyUser(team.map((t) => t.id), n);
}

/** The same notification for every approved member. Never throws. */
export async function notifyAllMembers(n: { title: string; body?: string | null; href?: string | null }): Promise<void> {
  const members = await soft("find members", () => db.select({ id: users.id }).from(users).where(and(eq(users.role, "external"), eq(users.status, "approved"))), []);
  await notifyUser(members.map((m) => m.id), n);
}

async function seenAt(userId: number): Promise<Date> {
  const [row] = await db.select({ seenAt: notificationSeen.seenAt }).from(notificationSeen).where(eq(notificationSeen.userId, userId));
  return row?.seenAt ?? new Date(0);
}

/** How many things are new since this person last opened the page. */
export function unreadNotificationCount(who: Who): Promise<number> {
  return soft("count unread", async () => {
    const since = await seenAt(who.id);
    const [[mine], [posts]] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, who.id), gt(notifications.createdAt, since))),
      db.select({ n: sql<number>`count(*)::int` }).from(announcements).where(and(inArray(announcements.audience, audiencesFor(who)), gt(announcements.createdAt, since))),
    ]);
    return (mine?.n ?? 0) + (posts?.n ?? 0);
  }, 0);
}

/** Announcements and personal notifications together, newest first. */
export function notificationFeed(who: Who): Promise<FeedItem[]> {
  return soft("read the feed", async () => {
    const since = await seenAt(who.id);
    const [mine, posts] = await Promise.all([
      db.select().from(notifications).where(eq(notifications.userId, who.id)).orderBy(desc(notifications.createdAt)).limit(100),
      db.select({ a: announcements, author: users.name }).from(announcements).leftJoin(users, eq(users.id, announcements.authorId))
        .where(inArray(announcements.audience, audiencesFor(who))).orderBy(desc(announcements.createdAt)).limit(50),
    ]);
    const items: FeedItem[] = [
      ...mine.map((n) => ({ key: `n${n.id}`, kind: "notification" as const, id: n.id, title: n.title, body: n.body, href: n.href, from: null, audience: null, createdAt: n.createdAt.toISOString(), isNew: n.createdAt > since })),
      ...posts.map(({ a, author }) => ({ key: `a${a.id}`, kind: "announcement" as const, id: a.id, title: a.title, body: a.body, href: a.linkUrl, from: author, audience: a.audience, createdAt: a.createdAt.toISOString(), isNew: a.createdAt > since })),
    ];
    return items.sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  }, []);
}

/** Record that this person has looked at their notifications. */
export async function markSeen(userId: number): Promise<void> {
  await soft("mark seen", async () => {
    // The database's clock, the same one that stamps new notifications.
    await db.insert(notificationSeen).values({ userId, seenAt: sql`now()` }).onConflictDoUpdate({ target: notificationSeen.userId, set: { seenAt: sql`now()` } });
  }, undefined);
}
