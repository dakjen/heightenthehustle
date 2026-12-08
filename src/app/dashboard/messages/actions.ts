"use server";

import { FormState } from "@/types/form-state";
import { getSession } from "@/app/login/actions";
import { isStaff } from "@/lib/auth";
import { safeUserSelect } from "@/lib/users";
import { db } from "@/db";
import {
  users,
  massMessages,
  locations,
  demographics,
  businesses,
  individualMessages,
} from "@/db/schema";
import { eq, inArray, and, or, asc, desc, ne, arrayOverlaps, count } from "drizzle-orm";
import { revalidateMessagesPath } from "./revalidate";
import { sendEmail, newMessageEmail, appUrl } from "@/lib/email";
import type {
  BroadcastAudience,
  BroadcastPreview,
  ContactUser,
  MassMessageItem,
  MessageItem,
  MessageParticipant,
} from "./types";

const MAX_MESSAGE_LENGTH = 5000;

/** Link every message-notification email points at. */
function messagesLink() {
  return `${appUrl()}/dashboard/messages`;
}

function cleanPhotoUrl(url: string | null | undefined): string | null {
  if (!url || url.includes("example.com")) return null;
  return url;
}

function toParticipant(u: {
  id: number;
  name: string;
  email: string;
  role: "admin" | "internal" | "external";
  profilePhotoUrl: string | null;
}): MessageParticipant {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    profilePhotoUrl: cleanPhotoUrl(u.profilePhotoUrl),
  };
}

/**
 * Send a direct message to a specific user and return the persisted message.
 * Enforces that external members can only initiate messages to HTH team/admins
 * (or continue an existing thread).
 */
export async function sendDirectMessage(
  recipientId: number,
  rawContent: string,
): Promise<{ message?: MessageItem; error?: string }> {
  const session = await getSession();
  if (!session?.user) {
    return { error: "Please sign in to send messages." };
  }

  const content = rawContent.trim();
  if (!content) {
    return { error: "Write a message before sending." };
  }
  if (content.length > MAX_MESSAGE_LENGTH) {
    return { error: `Messages must be ${MAX_MESSAGE_LENGTH.toLocaleString()} characters or fewer.` };
  }
  if (!Number.isInteger(recipientId) || recipientId <= 0) {
    return { error: "Choose someone to message." };
  }
  if (recipientId === session.user.id) {
    return { error: "You cannot message yourself." };
  }

  const [target] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      status: users.status,
      profilePhotoUrl: users.profilePhotoUrl,
    })
    .from(users)
    .where(eq(users.id, recipientId))
    .limit(1);

  if (!target) {
    return { error: "Recipient not found." };
  }

  // External members may only message HTH staff (admin/internal) or reply to an existing thread.
  if (session.user.role === "external" && target.role === "external") {
    const existing = await db
      .select({ id: individualMessages.id })
      .from(individualMessages)
      .where(
        or(
          and(
            eq(individualMessages.senderId, session.user.id),
            eq(individualMessages.recipientId, target.id),
          ),
          and(
            eq(individualMessages.senderId, target.id),
            eq(individualMessages.recipientId, session.user.id),
          ),
        ),
      )
      .limit(1);
    if (existing.length === 0) {
      return { error: "You can only start conversations with the Heighten The Hustle team." };
    }
  } else if (target.status !== "approved") {
    // Allow continuing an existing thread even if account status changed, otherwise require approved.
    const existing = await db
      .select({ id: individualMessages.id })
      .from(individualMessages)
      .where(
        or(
          and(
            eq(individualMessages.senderId, session.user.id),
            eq(individualMessages.recipientId, target.id),
          ),
          and(
            eq(individualMessages.senderId, target.id),
            eq(individualMessages.recipientId, session.user.id),
          ),
        ),
      )
      .limit(1);
    if (existing.length === 0) {
      return { error: "That account is not active." };
    }
  }

  try {
    const [inserted] = await db
      .insert(individualMessages)
      .values({
        senderId: session.user.id,
        recipientId: target.id,
        content,
        timestamp: new Date(),
      })
      .returning();

    // Notify the recipient by email. Direct messages are sent even when the
    // recipient has isOptedOut = true: opt-out covers mass broadcasts, not
    // one-to-one replies. Email failures never fail the send.
    try {
      const senderName = session.user.name || session.user.email || "the HTH team";
      await sendEmail({
        to: { email: target.email, name: target.name },
        ...newMessageEmail(target.name, senderName, content, messagesLink()),
      });
    } catch (error) {
      console.warn("New message email failed:", error);
    }

    await revalidateMessagesPath();

    return {
      message: {
        id: inserted.id,
        senderId: inserted.senderId,
        recipientId: inserted.recipientId,
        content: inserted.content,
        timestamp: inserted.timestamp.toISOString(),
        read: inserted.read,
        replyToMessageId: inserted.replyToMessageId,
        sender: toParticipant({
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
          role: session.user.role,
          profilePhotoUrl: session.user.profilePhotoUrl,
        }),
        recipient: toParticipant(target),
      },
    };
  } catch (error) {
    console.error("Error sending direct message:", error);
    return { error: "Could not send message. Please try again." };
  }
}

/** Legacy form-action wrapper kept for compatibility. */
export async function sendMessage(_prevState: FormState, formData: FormData): Promise<FormState> {
  const messageContent = (formData.get("messageContent") as string) ?? "";
  const recipientRaw = (formData.get("recipient") as string) ?? "";
  const recipientId = parseInt(recipientRaw, 10);

  if (Number.isNaN(recipientId)) {
    const [adminUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.status, "approved")))
      .limit(1);
    if (!adminUser) return { message: "", error: "Recipient not found." };
    const res = await sendDirectMessage(adminUser.id, messageContent);
    return res.error ? { message: "", error: res.error } : { message: "Message sent!", error: "" };
  }

  const res = await sendDirectMessage(recipientId, messageContent);
  return res.error ? { message: "", error: res.error } : { message: "Message sent!", error: "" };
}

/**
 * Directory of people the signed-in user may initiate a message with.
 * - External members see approved HTH admins and internal team members.
 * - Admins and internal team members see all approved team members and approved members (with business names).
 */
export async function getMessageDirectory(): Promise<ContactUser[]> {
  const session = await getSession();
  if (!session?.user) return [];

  const me = session.user;
  const isTeamMember = me.role === "admin" || me.role === "internal";

  try {
    const userRows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        profilePhotoUrl: users.profilePhotoUrl,
      })
      .from(users)
      .where(
        isTeamMember
          ? and(eq(users.status, "approved"), ne(users.id, me.id))
          : and(
              eq(users.status, "approved"),
              ne(users.id, me.id),
              inArray(users.role, ["admin", "internal"]),
            ),
      );

    const bizMap = new Map<number, string[]>();
    if (isTeamMember && userRows.length > 0) {
      const bizRows = await db
        .select({
          userId: businesses.userId,
          businessName: businesses.businessName,
        })
        .from(businesses)
        .where(eq(businesses.isArchived, false));

      for (const b of bizRows) {
        const list = bizMap.get(b.userId) ?? [];
        list.push(b.businessName);
        bizMap.set(b.userId, list);
      }
    }

    const roleOrder: Record<ContactUser["role"], number> = {
      admin: 0,
      internal: 1,
      external: 2,
    };

    return userRows
      .map((u) => ({
        ...toParticipant(u),
        businessNames: bizMap.get(u.id) ?? [],
      }))
      .sort((a, b) => {
        const r = roleOrder[a.role] - roleOrder[b.role];
        if (r !== 0) return r;
        return a.name.localeCompare(b.name);
      });
  } catch (error) {
    console.error("Error fetching message directory:", error);
    return [];
  }
}

/** Serialized direct messages for the signed-in user, oldest first. */
export async function getSerializedMessages(): Promise<MessageItem[]> {
  const session = await getSession();
  if (!session?.user) return [];
  const currentUserId = session.user.id;

  try {
    const rows = await db.query.individualMessages.findMany({
      where: or(
        eq(individualMessages.senderId, currentUserId),
        eq(individualMessages.recipientId, currentUserId),
      ),
      orderBy: asc(individualMessages.timestamp),
      with: {
        sender: {
          columns: { id: true, name: true, email: true, role: true, profilePhotoUrl: true },
        },
        recipient: {
          columns: { id: true, name: true, email: true, role: true, profilePhotoUrl: true },
        },
      },
    });

    return rows.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      recipientId: m.recipientId,
      content: m.content,
      timestamp: m.timestamp.toISOString(),
      read: m.read,
      replyToMessageId: m.replyToMessageId,
      sender: toParticipant(m.sender),
      recipient: toParticipant(m.recipient),
    }));
  } catch (error) {
    console.error("Error fetching messages:", error);
    return [];
  }
}

export async function getMassMessages(): Promise<MassMessageItem[]> {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return [];
  try {
    const rows = await db
      .select({
        id: massMessages.id,
        adminId: massMessages.adminId,
        adminName: users.name,
        content: massMessages.content,
        targetLocationIds: massMessages.targetLocationIds,
        targetDemographicIds: massMessages.targetDemographicIds,
        timestamp: massMessages.timestamp,
      })
      .from(massMessages)
      .innerJoin(users, eq(massMessages.adminId, users.id))
      .orderBy(desc(massMessages.timestamp));

    return rows.map((r) => ({
      ...r,
      timestamp: r.timestamp.toISOString(),
    }));
  } catch (error) {
    console.error("Error fetching mass messages:", error);
    return [];
  }
}

/** The recipient list for mass messaging. Staff only, and never the password hash. */
export async function getAllInternalUsers() {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return [];
  try {
    return await db.select(safeUserSelect).from(users);
  } catch (error) {
    console.error("Error fetching all internal users:", error);
    return [];
  }
}

interface ResolvedRecipient {
  id: number;
  name: string;
  email: string;
  isOptedOut: boolean;
  businessName: string | null;
}

async function resolveBroadcastRecipients(
  adminId: number,
  audience: BroadcastAudience,
  locationIds: number[],
  demographicIds: number[],
  excludeOptedOut: boolean,
): Promise<ResolvedRecipient[]> {
  const baseUserConds = [eq(users.status, "approved"), ne(users.id, adminId)];
  if (excludeOptedOut) {
    baseUserConds.push(eq(users.isOptedOut, false));
  }

  if (audience === "team") {
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        isOptedOut: users.isOptedOut,
      })
      .from(users)
      .where(and(...baseUserConds, inArray(users.role, ["admin", "internal"])))
      .orderBy(asc(users.name));
    return rows.map((r) => ({ ...r, businessName: null }));
  }

  if (audience === "all_members") {
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        isOptedOut: users.isOptedOut,
        businessName: businesses.businessName,
      })
      .from(users)
      .leftJoin(
        businesses,
        and(eq(businesses.userId, users.id), eq(businesses.isArchived, false)),
      )
      .where(and(...baseUserConds, eq(users.role, "external")))
      .orderBy(asc(users.name));

    const dedup = new Map<number, ResolvedRecipient>();
    for (const r of rows) {
      if (!dedup.has(r.id)) {
        dedup.set(r.id, {
          id: r.id,
          name: r.name,
          email: r.email,
          isOptedOut: r.isOptedOut,
          businessName: r.businessName ?? null,
        });
      }
    }
    return Array.from(dedup.values());
  }

  // filtered_members
  const filterConds = [];
  if (locationIds.length > 0) {
    filterConds.push(
      or(
        inArray(businesses.locationId, locationIds),
        inArray(businesses.stateLocationId, locationIds),
        inArray(businesses.regionLocationId, locationIds),
      ),
    );
  }
  if (demographicIds.length > 0) {
    filterConds.push(arrayOverlaps(businesses.demographicIds, demographicIds));
  }

  if (filterConds.length === 0) {
    return [];
  }

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isOptedOut: users.isOptedOut,
      businessName: businesses.businessName,
    })
    .from(users)
    .innerJoin(
      businesses,
      and(eq(businesses.userId, users.id), eq(businesses.isArchived, false)),
    )
    .where(and(...baseUserConds, eq(users.role, "external"), ...filterConds))
    .orderBy(asc(users.name));

  const dedup = new Map<number, ResolvedRecipient>();
  for (const r of rows) {
    if (!dedup.has(r.id)) {
      dedup.set(r.id, {
        id: r.id,
        name: r.name,
        email: r.email,
        isOptedOut: r.isOptedOut,
        businessName: r.businessName ?? null,
      });
    }
  }
  return Array.from(dedup.values());
}

/** Preview exactly who will receive a broadcast before sending. Admin only. */
export async function getBroadcastPreview(
  audience: BroadcastAudience,
  locationIds: number[],
  demographicIds: number[],
  excludeOptedOut: boolean,
): Promise<BroadcastPreview> {
  const session = await getSession();
  if (!session?.user || session.user.role !== "admin") {
    return { totalRecipients: 0, emailableRecipients: 0, optedOutCount: 0, sample: [] };
  }

  try {
    const recipients = await resolveBroadcastRecipients(
      session.user.id,
      audience,
      locationIds,
      demographicIds,
      excludeOptedOut,
    );
    const emailableRecipients = recipients.filter((r) => !r.isOptedOut && Boolean(r.email)).length;
    const optedOutCount = recipients.filter((r) => r.isOptedOut).length;

    return {
      totalRecipients: recipients.length,
      emailableRecipients,
      optedOutCount,
      sample: recipients.slice(0, 50),
    };
  } catch (error) {
    console.error("Error previewing broadcast recipients:", error);
    return { totalRecipients: 0, emailableRecipients: 0, optedOutCount: 0, sample: [] };
  }
}

export async function sendMassMessage(_prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session?.user || session.user.role !== "admin") {
    return { message: "", error: "Unauthorized: Only admins can send broadcasts." };
  }

  const massMessageContent = ((formData.get("massMessageContent") as string) ?? "").trim();
  const audienceRaw = (formData.get("audience") as string) ?? "filtered_members";
  const audience: BroadcastAudience =
    audienceRaw === "all_members" || audienceRaw === "team" || audienceRaw === "filtered_members"
      ? audienceRaw
      : "filtered_members";
  const targetLocationIds = formData
    .getAll("locations")
    .map((id) => parseInt(id as string, 10))
    .filter((id) => !Number.isNaN(id));
  const targetDemographicIds = formData
    .getAll("demographics")
    .map((id) => parseInt(id as string, 10))
    .filter((id) => !Number.isNaN(id));
  const excludeOptedOut = formData.get("excludeOptedOut") === "on";

  if (!massMessageContent) {
    return { message: "", error: "Message content is required." };
  }
  if (massMessageContent.length > MAX_MESSAGE_LENGTH) {
    return { message: "", error: `Message must be ${MAX_MESSAGE_LENGTH.toLocaleString()} characters or fewer.` };
  }

  try {
    const targetedUsers = await resolveBroadcastRecipients(
      session.user.id,
      audience,
      targetLocationIds,
      targetDemographicIds,
      excludeOptedOut,
    );

    if (targetedUsers.length === 0) {
      return {
        message: "",
        error:
          audience === "filtered_members" &&
          targetLocationIds.length === 0 &&
          targetDemographicIds.length === 0
            ? "Select at least one location or demographic filter, or switch the audience to all members."
            : "No recipients match the current audience settings.",
      };
    }

    await db.insert(massMessages).values({
      adminId: session.user.id,
      content: massMessageContent,
      targetLocationIds: audience === "filtered_members" ? targetLocationIds : [],
      targetDemographicIds: audience === "filtered_members" ? targetDemographicIds : [],
      timestamp: new Date(),
    });

    const now = new Date();
    await db.insert(individualMessages).values(
      targetedUsers.map((user) => ({
        senderId: session.user!.id,
        recipientId: user.id,
        content: massMessageContent,
        timestamp: now,
      })),
    );

    // Mass messages always respect opt-out for email copies.
    const emailable = targetedUsers.filter((user) => !user.isOptedOut && user.email);
    try {
      const senderName = session.user.name || session.user.email || "the HTH team";
      const link = messagesLink();
      await Promise.all(
        emailable.map((user) =>
          sendEmail({
            to: { email: user.email, name: user.name },
            ...newMessageEmail(user.name, senderName, massMessageContent, link),
          }),
        ),
      );
    } catch (error) {
      console.warn("Mass message email failed:", error);
    }

    await revalidateMessagesPath();
    return {
      message: `Broadcast sent to ${targetedUsers.length} ${targetedUsers.length === 1 ? "person" : "people"} (${emailable.length} emailed).`,
      error: "",
    };
  } catch (error) {
    console.error("Error sending mass message:", error);
    return { message: "", error: "Failed to send broadcast." };
  }
}

export async function getAvailableLocations() {
  if (!(await getSession())?.user) return [];
  try {
    return await db.select().from(locations).orderBy(asc(locations.name));
  } catch (error) {
    console.error("Error fetching available locations:", error);
    return [];
  }
}

export async function getAvailableDemographics() {
  if (!(await getSession())?.user) return [];
  try {
    return await db.select().from(demographics).orderBy(asc(demographics.name));
  } catch (error) {
    console.error("Error fetching available demographics:", error);
    return [];
  }
}

export async function getIndividualMessages(currentUserId: number) {
  const session = await getSession();
  if (!session?.user) return [];
  currentUserId = session.user.id;
  try {
    return await db.query.individualMessages.findMany({
      where: or(
        eq(individualMessages.senderId, currentUserId),
        eq(individualMessages.recipientId, currentUserId),
      ),
      orderBy: asc(individualMessages.timestamp),
      with: {
        sender: { columns: { id: true, name: true, email: true } },
        recipient: { columns: { id: true, name: true, email: true } },
      },
    });
  } catch (error) {
    console.error("Error fetching individual messages:", error);
    return [];
  }
}

export async function getConversations(currentUserId: number, teamChat: boolean = false) {
  const session = await getSession();
  if (!session?.user) return [];
  currentUserId = session.user.id;
  try {
    const messages = await db.query.individualMessages.findMany({
      where: or(
        eq(individualMessages.senderId, currentUserId),
        eq(individualMessages.recipientId, currentUserId),
      ),
      with: {
        sender: { columns: { id: true, name: true, email: true, role: true } },
        recipient: { columns: { id: true, name: true, email: true, role: true } },
      },
    });

    const conversations = messages.reduce(
      (acc, msg) => {
        const otherUser = msg.senderId === currentUserId ? msg.recipient : msg.sender;
        if (!acc.find((c) => c.id === otherUser.id)) {
          if (teamChat) {
            if (otherUser.role === "admin" || otherUser.role === "internal") {
              acc.push(otherUser);
            }
          } else {
            acc.push(otherUser);
          }
        }
        return acc;
      },
      [] as { id: number; name: string; email: string; role: "admin" | "internal" | "external" }[],
    );

    return conversations;
  } catch (error) {
    console.error("Error fetching conversations:", error);
    return [];
  }
}

/** Number of unread messages addressed to the signed-in user. 0 when signed out or on error. */
export async function getUnreadCount(): Promise<number> {
  const session = await getSession();
  if (!session || !session.user) return 0;
  try {
    const [row] = await db
      .select({ value: count() })
      .from(individualMessages)
      .where(
        and(
          eq(individualMessages.recipientId, session.user.id),
          eq(individualMessages.read, false),
        ),
      );
    return row?.value ?? 0;
  } catch (error) {
    console.error("Error counting unread messages:", error);
    return 0;
  }
}

/** Mark every message from `otherUserId` to the signed-in user as read. */
export async function markConversationRead(otherUserId: number): Promise<void> {
  const session = await getSession();
  if (!session || !session.user) return;
  try {
    await db
      .update(individualMessages)
      .set({ read: true })
      .where(
        and(
          eq(individualMessages.senderId, otherUserId),
          eq(individualMessages.recipientId, session.user.id),
          eq(individualMessages.read, false),
        ),
      );
    await revalidateMessagesPath();
  } catch (error) {
    console.error("Error marking conversation read:", error);
  }
}

export async function getUserById(userId: number) {
  const session = await getSession();
  if (!session?.user) return null;
  try {
    const result = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return result.length > 0 ? result[0] : null;
  } catch (error) {
    console.error("Error fetching user by ID:", error);
    return null;
  }
}

export async function getApplicableBusinesses(
  locationIds: number[],
  demographicIds: number[],
): Promise<{ id: number; businessName: string; ownerName: string }[]> {
  const session = await getSession();
  if (!session?.user || !isStaff(session.user)) return [];
  const conditions = [];
  if (locationIds.length > 0) {
    conditions.push(
      or(
        inArray(businesses.locationId, locationIds),
        inArray(businesses.stateLocationId, locationIds),
        inArray(businesses.regionLocationId, locationIds),
      ),
    );
  }
  if (demographicIds.length > 0) {
    conditions.push(arrayOverlaps(businesses.demographicIds, demographicIds));
  }

  if (conditions.length === 0) {
    return [];
  }

  try {
    return await db
      .select({
        id: businesses.id,
        businessName: businesses.businessName,
        ownerName: businesses.ownerName,
      })
      .from(businesses)
      .innerJoin(users, eq(users.id, businesses.userId))
      .where(and(eq(businesses.isArchived, false), ...conditions));
  } catch (error) {
    console.error("Error fetching applicable businesses:", error);
    return [];
  }
}
