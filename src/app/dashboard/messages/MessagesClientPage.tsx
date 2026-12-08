"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Demographic, Location } from "@/db/schema";
import {
  getSerializedMessages,
  markConversationRead,
  sendDirectMessage,
} from "./actions";
import Avatar from "./Avatar";
import BroadcastPanel from "./BroadcastPanel";
import type {
  ContactUser,
  MassMessageItem,
  MessageItem,
  MessageRole,
} from "./types";

interface MessagesClientPageProps {
  currentUserId: number;
  currentUserRole: MessageRole;
  initialMessages: MessageItem[];
  directory: ContactUser[];
  initialMassMessages: MassMessageItem[];
  initialLocations: Location[];
  initialDemographics: Demographic[];
  initialView?: "inbox" | "broadcast";
  initialRecipientId?: number | null;
}

type InboxFilter = "all" | "members" | "team" | "unread";
type DirectoryFilter = "all" | "team" | "members";

// ---------------------------------------------------------------------------
// Date & display helpers
// ---------------------------------------------------------------------------

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dateYearFmt = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const fullStampFmt = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatDayDivider(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return "Today";
  if (isSameDay(d, yesterday)) return "Yesterday";
  return d.getFullYear() === now.getFullYear() ? dateFmt.format(d) : dateYearFmt.format(d);
}

function formatListTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return timeFmt.format(d);
  if (isSameDay(d, yesterday)) return "Yesterday";
  return d.getFullYear() === now.getFullYear() ? dateFmt.format(d) : dateYearFmt.format(d);
}

function formatClock(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return timeFmt.format(d);
}

function roleLabel(role: MessageRole): string {
  if (role === "admin") return "Admin";
  if (role === "internal") return "HTH Team";
  return "Member";
}

function roleBadgeClass(role: MessageRole): string {
  if (role === "admin") return "bg-[#910000]/10 text-[#910000]";
  if (role === "internal") return "bg-[#2b2b2b]/10 text-[#2b2b2b]";
  return "bg-black/[0.06] text-gray-600";
}

function isTeamRole(role: MessageRole): boolean {
  return role === "admin" || role === "internal";
}

// ---------------------------------------------------------------------------
// Minimal inline icons
// ---------------------------------------------------------------------------

function SearchIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path
        fillRule="evenodd"
        d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function PlusIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10 4.5v11M4.5 10h11" />
    </svg>
  );
}

function ArrowUpIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10 15.5V4.5M5 9.5l5-5 5 5" />
    </svg>
  );
}

function BackIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12.5 15l-5-5 5-5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function MessagesClientPage({
  currentUserId,
  currentUserRole,
  initialMessages,
  directory,
  initialMassMessages,
  initialLocations,
  initialDemographics,
  initialView = "inbox",
  initialRecipientId = null,
}: MessagesClientPageProps) {
  const isAdmin = currentUserRole === "admin";
  const isTeamUser = currentUserRole === "admin" || currentUserRole === "internal";

  const [view, setView] = useState<"inbox" | "broadcast">(
    isAdmin && initialView === "broadcast" ? "broadcast" : "inbox",
  );
  const [messages, setMessages] = useState<MessageItem[]>(initialMessages);
  const [searchQuery, setSearchQuery] = useState("");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("all");
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryFilter, setDirectoryFilter] = useState<DirectoryFilter>("all");

  const [selectedUserId, setSelectedUserId] = useState<number | null>(() => {
    if (initialRecipientId && initialRecipientId !== currentUserId) {
      return initialRecipientId;
    }
    if (initialMessages.length > 0) {
      const latest = initialMessages[initialMessages.length - 1];
      return latest.senderId === currentUserId ? latest.recipientId : latest.senderId;
    }
    return null;
  });
  const [composingNew, setComposingNew] = useState<boolean>(
    () => !initialRecipientId && initialMessages.length === 0,
  );
  const [narrowShowDetail, setNarrowShowDetail] = useState<boolean>(
    () => Boolean(initialRecipientId),
  );

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const directoryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  // Unified lookup map of every known contact
  const contactsById = useMemo(() => {
    const map = new Map<number, ContactUser>();
    for (const c of directory) {
      map.set(c.id, c);
    }
    for (const m of messages) {
      const other = m.senderId === currentUserId ? m.recipient : m.sender;
      if (other.id !== currentUserId && !map.has(other.id)) {
        map.set(other.id, { ...other, businessNames: [] });
      }
    }
    return map;
  }, [directory, messages, currentUserId]);

  // Build sorted conversation summaries
  const conversations = useMemo(() => {
    const map = new Map<
      number,
      { contact: ContactUser; lastMessage: MessageItem | null; unreadCount: number }
    >();

    for (const msg of messages) {
      const otherId = msg.senderId === currentUserId ? msg.recipientId : msg.senderId;
      if (otherId === currentUserId) continue;
      const contact =
        contactsById.get(otherId) ?? {
          ...(msg.senderId === currentUserId ? msg.recipient : msg.sender),
          businessNames: [],
        };

      const entry = map.get(otherId) ?? { contact, lastMessage: null, unreadCount: 0 };
      if (!entry.lastMessage || msg.timestamp >= entry.lastMessage.timestamp) {
        entry.lastMessage = msg;
      }
      if (msg.senderId === otherId && msg.recipientId === currentUserId && !msg.read) {
        entry.unreadCount += 1;
      }
      map.set(otherId, entry);
    }

    if (selectedUserId !== null && !map.has(selectedUserId)) {
      const pending = contactsById.get(selectedUserId);
      if (pending) {
        map.set(selectedUserId, { contact: pending, lastMessage: null, unreadCount: 0 });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (!a.lastMessage && !b.lastMessage) return a.contact.name.localeCompare(b.contact.name);
      if (!a.lastMessage) return -1;
      if (!b.lastMessage) return 1;
      return new Date(b.lastMessage.timestamp).getTime() - new Date(a.lastMessage.timestamp).getTime();
    });
  }, [messages, currentUserId, contactsById, selectedUserId]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  // Filter conversations for the left rail
  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter(({ contact, lastMessage, unreadCount }) => {
      if (isTeamUser) {
        if (inboxFilter === "members" && contact.role !== "external") return false;
        if (inboxFilter === "team" && !isTeamRole(contact.role)) return false;
        if (inboxFilter === "unread" && unreadCount === 0) return false;
      }
      if (!q) return true;
      return [contact.name, contact.email, ...contact.businessNames, lastMessage?.content ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [conversations, inboxFilter, isTeamUser, searchQuery]);

  // For members: HTH team members they haven't messaged yet
  const unmessagedTeamContacts = useMemo(() => {
    if (isTeamUser) return [];
    const existingIds = new Set(conversations.map((c) => c.contact.id));
    const q = searchQuery.trim().toLowerCase();
    return directory.filter((person) => {
      if (existingIds.has(person.id)) return false;
      if (!q) return true;
      return `${person.name} ${person.email}`.toLowerCase().includes(q);
    });
  }, [isTeamUser, conversations, directory, searchQuery]);

  const selectedContact =
    !composingNew && selectedUserId !== null ? (contactsById.get(selectedUserId) ?? null) : null;

  const activeThread = useMemo(() => {
    if (!selectedContact) return [];
    return messages
      .filter(
        (m) =>
          (m.senderId === currentUserId && m.recipientId === selectedContact.id) ||
          (m.senderId === selectedContact.id && m.recipientId === currentUserId),
      )
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [messages, currentUserId, selectedContact]);

  const lastOutgoingId = useMemo(() => {
    for (let i = activeThread.length - 1; i >= 0; i--) {
      if (activeThread[i].senderId === currentUserId) return activeThread[i].id;
    }
    return null;
  }, [activeThread, currentUserId]);

  const filteredDirectory = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    return directory.filter((person) => {
      if (isTeamUser) {
        if (directoryFilter === "team" && !isTeamRole(person.role)) return false;
        if (directoryFilter === "members" && person.role !== "external") return false;
      }
      if (!q) return true;
      return [person.name, person.email, ...person.businessNames]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [directory, directoryQuery, directoryFilter, isTeamUser]);

  const existingPartnerIds = useMemo(() => {
    const set = new Set<number>();
    for (const m of messages) {
      set.add(m.senderId === currentUserId ? m.recipientId : m.senderId);
    }
    return set;
  }, [messages, currentUserId]);

  // Mark incoming messages in the active conversation as read
  useEffect(() => {
    if (!selectedContact || view !== "inbox") return;
    const targetId = selectedContact.id;
    const hasUnread = messages.some(
      (m) => m.senderId === targetId && m.recipientId === currentUserId && !m.read,
    );
    if (!hasUnread) return;

    setMessages((prev) =>
      prev.map((m) =>
        m.senderId === targetId && m.recipientId === currentUserId && !m.read
          ? { ...m, read: true }
          : m,
      ),
    );
    void markConversationRead(targetId);
  }, [selectedContact, messages, currentUserId, view]);

  // Keep scrolled to latest message
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeThread.length, selectedContact?.id]);

  // Focus composer or directory search on open
  useEffect(() => {
    if (view !== "inbox") return;
    if (composingNew) {
      directoryInputRef.current?.focus();
    } else if (selectedContact) {
      textareaRef.current?.focus();
    }
  }, [composingNew, selectedContact, view]);

  // Silent background sync every 25s while tab is visible
  useEffect(() => {
    if (view !== "inbox") return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void getSerializedMessages().then(setMessages);
      }
    }, 25_000);
    return () => clearInterval(interval);
  }, [view]);

  // Auto-resize composer textarea
  const adjustTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [draft, adjustTextareaHeight]);

  const openConversation = (userId: number) => {
    setSelectedUserId(userId);
    setComposingNew(false);
    setNarrowShowDetail(true);
    setSendError("");
  };

  const openNewMessage = () => {
    setView("inbox");
    setComposingNew(true);
    setDirectoryQuery("");
    setDirectoryFilter("all");
    setNarrowShowDetail(true);
    setSendError("");
  };

  const handleSend = async () => {
    if (!selectedContact || sending) return;
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    setSendError("");

    const result = await sendDirectMessage(selectedContact.id, text);
    setSending(false);

    if (result.error) {
      setSendError(result.error);
      return;
    }

    if (result.message) {
      const created = result.message;
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      setDraft("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
        textareaRef.current.focus();
      }
    }
  };

  const teamDirectoryList = filteredDirectory.filter((p) => isTeamRole(p.role));
  const memberDirectoryList = filteredDirectory.filter((p) => p.role === "external");

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      {/* ================================================================= */}
      {/* FULL-BLEED TOP WORKSPACE BAR                                      */}
      {/* ================================================================= */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] bg-white px-5 @3xl:px-8">
        <div className="flex items-center gap-5 @3xl:gap-7">
          <div className="flex items-center gap-3 py-3.5">
            <h1 className="text-3xl @3xl:text-[2.35rem] leading-none tracking-[0.03em] text-[#171717]">
              Messages
            </h1>
            {!isAdmin && totalUnread > 0 && (
              <span className="rounded-full bg-[#910000] px-2.5 py-0.5 text-xs font-bold leading-none text-white">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            )}
          </div>

          {isAdmin && (
            <>
              <span aria-hidden="true" className="h-6 w-px bg-black/10" />
              <nav
                className="flex items-stretch gap-5 self-stretch"
                role="tablist"
                aria-label="Messaging views"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "inbox"}
                  onClick={() => setView("inbox")}
                  className={`relative flex items-center gap-2 py-4 text-sm font-semibold transition-colors ${
                    view === "inbox" ? "text-[#171717]" : "text-gray-400 hover:text-gray-700"
                  }`}
                >
                  <span>Inbox</span>
                  {totalUnread > 0 && (
                    <span className="rounded-full bg-[#910000] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                      {totalUnread > 99 ? "99+" : totalUnread}
                    </span>
                  )}
                  {view === "inbox" && (
                    <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#910000]" />
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "broadcast"}
                  onClick={() => setView("broadcast")}
                  className={`relative flex items-center py-4 text-sm font-semibold transition-colors ${
                    view === "broadcast" ? "text-[#171717]" : "text-gray-400 hover:text-gray-700"
                  }`}
                >
                  <span>Broadcast</span>
                  {view === "broadcast" && (
                    <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#910000]" />
                  )}
                </button>
              </nav>
            </>
          )}
        </div>

        <div className="py-2.5">
          <button
            type="button"
            onClick={openNewMessage}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              view === "inbox" && composingNew
                ? "bg-[#2b2b2b] text-white"
                : "bg-[#910000] text-white hover:bg-[#7a0000]"
            }`}
          >
            <PlusIcon className="h-4 w-4" />
            <span>New message</span>
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* BODY: BROADCAST OR FULL-BLEED INBOX                               */}
      {/* ================================================================= */}
      {view === "broadcast" && isAdmin ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#f6f6f5] px-5 py-6 @3xl:px-8 @5xl:px-10">
          <BroadcastPanel
            locations={initialLocations}
            demographics={initialDemographics}
            sentBroadcasts={initialMassMessages}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* ------------------------------------------------------------- */}
          {/* LEFT RAIL: Warm stone conversation list                       */}
          {/* ------------------------------------------------------------- */}
          <aside
            className={`${
              narrowShowDetail ? "hidden @2xl:flex" : "flex"
            } w-full shrink-0 flex-col border-r border-black/[0.07] bg-[#f7f7f5] @2xl:w-[17rem] @4xl:w-[20rem] @6xl:w-[22.5rem]`}
          >
            {/* Search & staff filter strip */}
            <div className="shrink-0 px-4 pt-4 pb-2">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isTeamUser ? "Search people, businesses…" : "Search messages…"}
                  aria-label="Search conversations"
                  className="w-full rounded-xl border border-black/[0.09] bg-white py-2 pl-10 pr-3.5 text-sm text-[#171717] placeholder-gray-400 transition focus:border-[#910000] focus:outline-none focus:ring-2 focus:ring-[#910000]/15"
                />
              </div>

              {isTeamUser && (
                <div
                  className="mt-3 flex items-center gap-4 border-b border-black/[0.07] px-1"
                  role="tablist"
                  aria-label="Filter inbox"
                >
                  {(
                    [
                      ["all", "All"],
                      ["members", "Members"],
                      ["team", "Team"],
                      ...(totalUnread > 0 ? [["unread", `Unread (${totalUnread})`] as const] : []),
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={inboxFilter === key}
                      onClick={() => setInboxFilter(key)}
                      className={`relative pb-2.5 text-xs font-semibold transition-colors ${
                        inboxFilter === key
                          ? "text-[#171717]"
                          : "text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      {label}
                      {inboxFilter === key && (
                        <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#910000]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Conversation items */}
            <div className="flex-1 overflow-y-auto px-3 pb-4 pt-1">
              {filteredConversations.length === 0 && unmessagedTeamContacts.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <p className="text-sm font-semibold text-gray-800">
                    {searchQuery.trim()
                      ? "No matching conversations"
                      : inboxFilter === "unread"
                        ? "All caught up"
                        : "No conversations yet"}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {searchQuery.trim()
                      ? "Try a different name or clear your search."
                      : "Start a new message to reach someone directly."}
                  </p>
                  {!searchQuery.trim() && inboxFilter !== "unread" && (
                    <button
                      type="button"
                      onClick={openNewMessage}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#910000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7a0000]"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      New message
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {filteredConversations.length > 0 && (
                    <ul className="space-y-1">
                      {filteredConversations.map(({ contact, lastMessage, unreadCount }) => {
                        const active = !composingNew && selectedUserId === contact.id;
                        const subtitle =
                          contact.businessNames.length > 0
                            ? contact.businessNames[0]
                            : isTeamRole(contact.role)
                              ? roleLabel(contact.role)
                              : null;

                        return (
                          <li key={contact.id}>
                            <button
                              type="button"
                              onClick={() => openConversation(contact.id)}
                              aria-current={active ? "true" : undefined}
                              className={`relative flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-all ${
                                active
                                  ? "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06]"
                                  : "hover:bg-white/70"
                              }`}
                            >
                              {active && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#910000]"
                                />
                              )}
                              <Avatar
                                name={contact.name}
                                photoUrl={contact.profilePhotoUrl}
                                role={contact.role}
                                size="md"
                                active={active}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span
                                    className={`truncate text-sm ${
                                      unreadCount > 0
                                        ? "font-bold text-[#171717]"
                                        : "font-semibold text-gray-900"
                                    }`}
                                  >
                                    {contact.name}
                                  </span>
                                  {lastMessage && (
                                    <span className="shrink-0 text-[11px] text-gray-400 tabular-nums">
                                      {formatListTime(lastMessage.timestamp)}
                                    </span>
                                  )}
                                </div>

                                {subtitle && (
                                  <p className="truncate text-[11px] font-medium text-gray-500">
                                    {subtitle}
                                  </p>
                                )}

                                <div className="mt-1 flex items-center gap-2">
                                  <p
                                    className={`truncate text-xs ${
                                      unreadCount > 0
                                        ? "font-semibold text-[#171717]"
                                        : "text-gray-500"
                                    }`}
                                  >
                                    {lastMessage
                                      ? `${lastMessage.senderId === currentUserId ? "You: " : ""}${lastMessage.content}`
                                      : "New conversation"}
                                  </p>
                                  {unreadCount > 0 && (
                                    <span
                                      className="ml-auto inline-flex min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-[#910000] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                                      aria-label={`${unreadCount} unread`}
                                    >
                                      {unreadCount > 99 ? "99+" : unreadCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {/* For members: quick-access HTH team roster */}
                  {!isTeamUser && unmessagedTeamContacts.length > 0 && (
                    <div className={filteredConversations.length > 0 ? "mt-5 pt-4 border-t border-black/[0.07]" : "mt-1"}>
                      <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-gray-400">
                        HTH Team
                      </p>
                      <ul className="space-y-1">
                        {unmessagedTeamContacts.map((person) => (
                          <li key={person.id}>
                            <button
                              type="button"
                              onClick={() => openConversation(person.id)}
                              className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white"
                            >
                              <Avatar
                                name={person.name}
                                photoUrl={person.profilePhotoUrl}
                                role={person.role}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-gray-900 group-hover:text-[#910000]">
                                  {person.name}
                                </p>
                                <p className="truncate text-xs text-gray-500">
                                  {roleLabel(person.role)}
                                </p>
                              </div>
                              <span className="shrink-0 text-xs font-semibold text-[#910000]">
                                Message
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>

          {/* ------------------------------------------------------------- */}
          {/* RIGHT CANVAS: Pure white open thread or directory             */}
          {/* ------------------------------------------------------------- */}
          <section
            className={`${
              narrowShowDetail ? "flex" : "hidden @2xl:flex"
            } min-w-0 flex-1 flex-col bg-white`}
          >
            {composingNew ? (
              /* ---------------- OPEN NEW MESSAGE DIRECTORY ---------------- */
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-black/[0.07] px-5 py-4 @3xl:px-8 @5xl:px-10">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setNarrowShowDetail(false);
                        if (selectedUserId !== null) setComposingNew(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-gray-600 hover:bg-black/[0.05] @2xl:hidden"
                    >
                      <BackIcon />
                      <span>Inbox</span>
                    </button>
                    <h2 className="truncate text-2xl @3xl:text-3xl leading-none tracking-[0.02em] text-[#171717]">
                      Start a conversation
                    </h2>
                  </div>

                  {selectedUserId !== null && (
                    <button
                      type="button"
                      onClick={() => setComposingNew(false)}
                      className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-500 transition hover:bg-black/[0.05] hover:text-gray-900"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {/* Search + audience tabs */}
                <div className="shrink-0 border-b border-black/[0.06] px-5 py-4 @3xl:px-8 @5xl:px-10">
                  <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center">
                    <div className="relative flex-1 max-w-xl">
                      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <input
                        ref={directoryInputRef}
                        type="search"
                        value={directoryQuery}
                        onChange={(e) => setDirectoryQuery(e.target.value)}
                        placeholder={
                          isTeamUser
                            ? "Find a member, business, or teammate…"
                            : "Find someone on the HTH team…"
                        }
                        aria-label="Search recipients"
                        className="w-full rounded-xl border border-black/[0.1] bg-[#f7f7f5] py-2.5 pl-10 pr-4 text-sm text-[#171717] placeholder-gray-400 transition focus:border-[#910000] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#910000]/15"
                      />
                    </div>

                    {isTeamUser && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        {(
                          [
                            ["all", "Everyone"],
                            ["team", "HTH Team"],
                            ["members", "Members"],
                          ] as const
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setDirectoryFilter(key)}
                            className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                              directoryFilter === key
                                ? "bg-[#2b2b2b] text-white"
                                : "bg-[#f4f4f2] text-gray-700 hover:bg-black/[0.08]"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Directory body */}
                <div className="flex-1 overflow-y-auto px-5 py-6 @3xl:px-8 @5xl:px-10">
                  {filteredDirectory.length === 0 ? (
                    <div className="py-16 text-center">
                      <p className="font-display text-2xl text-gray-900">No matches found</p>
                      <p className="mt-1 text-sm text-gray-500">
                        Try another name, business name, or email address.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-8">
                      {teamDirectoryList.length > 0 && (
                        <div>
                          <div className="mb-3 flex items-baseline justify-between">
                            <h3 className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-400">
                              Heighten The Hustle Team
                            </h3>
                            <span className="text-xs text-gray-400">{teamDirectoryList.length}</span>
                          </div>
                          <div className="grid gap-3 @xl:grid-cols-2 @5xl:grid-cols-3">
                            {teamDirectoryList.map((person) => {
                              const hasHistory = existingPartnerIds.has(person.id);
                              return (
                                <button
                                  key={person.id}
                                  type="button"
                                  onClick={() => openConversation(person.id)}
                                  className="group flex items-center gap-3.5 rounded-2xl bg-[#f7f7f5] p-4 text-left transition-all hover:bg-white hover:shadow-md hover:ring-1 hover:ring-[#910000]/35"
                                >
                                  <Avatar
                                    name={person.name}
                                    photoUrl={person.profilePhotoUrl}
                                    role={person.role}
                                    size="md"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate text-sm font-semibold text-[#171717] group-hover:text-[#910000]">
                                        {person.name}
                                      </span>
                                      <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleBadgeClass(person.role)}`}
                                      >
                                        {roleLabel(person.role)}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 truncate text-xs text-gray-500">
                                      {hasHistory ? "Open existing thread →" : person.email}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {isTeamUser && memberDirectoryList.length > 0 && (
                        <div>
                          <div className="mb-3 flex items-baseline justify-between">
                            <h3 className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-400">
                              Members
                            </h3>
                            <span className="text-xs text-gray-400">
                              {memberDirectoryList.length}
                            </span>
                          </div>
                          <div className="grid gap-2 @3xl:grid-cols-2">
                            {memberDirectoryList.map((person) => {
                              const hasHistory = existingPartnerIds.has(person.id);
                              return (
                                <button
                                  key={person.id}
                                  type="button"
                                  onClick={() => openConversation(person.id)}
                                  className="group flex items-center gap-3 rounded-xl border border-black/[0.06] bg-white px-4 py-3 text-left transition hover:border-[#910000]/40 hover:bg-[#faf8f8]"
                                >
                                  <Avatar
                                    name={person.name}
                                    photoUrl={person.profilePhotoUrl}
                                    role={person.role}
                                    size="sm"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline gap-x-2">
                                      <span className="truncate text-sm font-semibold text-[#171717] group-hover:text-[#910000]">
                                        {person.name}
                                      </span>
                                      {person.businessNames.length > 0 && (
                                        <span className="truncate text-xs font-medium text-gray-600">
                                          · {person.businessNames.join(", ")}
                                        </span>
                                      )}
                                    </div>
                                    <p className="truncate text-xs text-gray-400">{person.email}</p>
                                  </div>
                                  <span className="shrink-0 text-xs font-semibold text-[#910000] opacity-75 transition group-hover:opacity-100">
                                    {hasHistory ? "Open →" : "Message →"}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : selectedContact ? (
              /* ---------------- ACTIVE CONVERSATION THREAD ---------------- */
              <>
                {/* Thread header */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-black/[0.07] bg-white px-5 py-3.5 @3xl:px-8 @5xl:px-10">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => setNarrowShowDetail(false)}
                      aria-label="Back to inbox"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-gray-600 hover:bg-black/[0.05] @2xl:hidden"
                    >
                      <BackIcon />
                      <span>Inbox</span>
                    </button>

                    <Avatar
                      name={selectedContact.name}
                      photoUrl={selectedContact.profilePhotoUrl}
                      role={selectedContact.role}
                      size="md"
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <h2 className="truncate text-2xl leading-none tracking-[0.02em] text-[#171717]">
                          {selectedContact.name}
                        </h2>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${roleBadgeClass(selectedContact.role)}`}
                        >
                          {roleLabel(selectedContact.role)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-gray-500">
                        {selectedContact.businessNames.length > 0
                          ? `${selectedContact.businessNames.join(", ")} · ${selectedContact.email}`
                          : selectedContact.email}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Open message stream */}
                <div
                  ref={scrollRef}
                  className="flex-1 overflow-y-auto bg-white px-5 py-6 @3xl:px-8 @5xl:px-12"
                >
                  {activeThread.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                      <Avatar
                        name={selectedContact.name}
                        photoUrl={selectedContact.profilePhotoUrl}
                        role={selectedContact.role}
                        size="lg"
                      />
                      <h3 className="mt-4 text-3xl leading-none text-[#171717]">
                        {selectedContact.name}
                      </h3>
                      <p className="mt-1 text-xs font-medium uppercase tracking-[0.2em] text-gray-400">
                        {selectedContact.businessNames.length > 0
                          ? selectedContact.businessNames.join(" · ")
                          : roleLabel(selectedContact.role)}
                      </p>
                      <p className="mt-3 max-w-md text-sm text-gray-500">
                        Write your first message below. {selectedContact.name.split(" ")[0]} will
                        also get an email notification when it lands.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col">
                      {activeThread.map((msg, idx) => {
                        const mine = msg.senderId === currentUserId;
                        const prev = idx > 0 ? activeThread[idx - 1] : null;
                        const next = idx < activeThread.length - 1 ? activeThread[idx + 1] : null;

                        const msgDate = new Date(msg.timestamp);
                        const prevDate = prev ? new Date(prev.timestamp) : null;
                        const nextDate = next ? new Date(next.timestamp) : null;

                        const showDayDivider = !prevDate || !isSameDay(msgDate, prevDate);
                        const groupedWithPrev =
                          !showDayDivider &&
                          prev !== null &&
                          prev.senderId === msg.senderId &&
                          msgDate.getTime() - prevDate!.getTime() < 5 * 60_000;
                        const groupedWithNext =
                          next !== null &&
                          nextDate !== null &&
                          isSameDay(msgDate, nextDate) &&
                          next.senderId === msg.senderId &&
                          nextDate.getTime() - msgDate.getTime() < 5 * 60_000;

                        const isLastInCluster = !groupedWithNext;

                        const bubbleRadius = mine
                          ? groupedWithPrev && groupedWithNext
                            ? "rounded-2xl rounded-r-md"
                            : groupedWithPrev
                              ? "rounded-2xl rounded-tr-md"
                              : groupedWithNext
                                ? "rounded-2xl rounded-br-md"
                                : "rounded-2xl rounded-br-sm"
                          : groupedWithPrev && groupedWithNext
                            ? "rounded-2xl rounded-l-md"
                            : groupedWithPrev
                              ? "rounded-2xl rounded-tl-md"
                              : groupedWithNext
                                ? "rounded-2xl rounded-bl-md"
                                : "rounded-2xl rounded-bl-sm";

                        return (
                          <div key={msg.id}>
                            {showDayDivider && (
                              <div className="my-7 flex items-center gap-4 first:mt-0">
                                <div className="h-px flex-1 bg-black/[0.06]" />
                                <span className="font-display text-sm tracking-[0.18em] text-gray-400">
                                  {formatDayDivider(msg.timestamp)}
                                </span>
                                <div className="h-px flex-1 bg-black/[0.06]" />
                              </div>
                            )}

                            <div
                              className={`flex items-end gap-2.5 ${
                                mine ? "justify-end" : "justify-start"
                              } ${groupedWithPrev ? "mt-1" : "mt-4"}`}
                            >
                              {!mine && (
                                <div className="w-7 shrink-0">
                                  {isLastInCluster && (
                                    <Avatar
                                      name={msg.sender.name}
                                      photoUrl={msg.sender.profilePhotoUrl}
                                      role={msg.sender.role}
                                      size="xs"
                                    />
                                  )}
                                </div>
                              )}

                              <div
                                className={`flex max-w-[min(85%,46rem)] flex-col ${
                                  mine ? "items-end" : "items-start"
                                }`}
                              >
                                <div
                                  title={fullStampFmt.format(msgDate)}
                                  className={`px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words ${bubbleRadius} ${
                                    mine
                                      ? "bg-[#910000] text-white"
                                      : "bg-[#f2f1ef] text-[#171717]"
                                  }`}
                                >
                                  {msg.content}
                                </div>

                                {isLastInCluster && (
                                  <div
                                    className={`mt-1.5 flex items-center gap-1.5 px-1 text-[11px] text-gray-400 ${
                                      mine ? "justify-end" : "justify-start"
                                    }`}
                                  >
                                    <span>{formatClock(msg.timestamp)}</span>
                                    {mine && msg.id === lastOutgoingId && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{msg.read ? "Read" : "Sent"}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Airy floating composer */}
                <div className="shrink-0 bg-white px-5 pb-5 pt-2 @3xl:px-8 @5xl:px-12">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSend();
                    }}
                  >
                    <div className="flex items-end gap-3 rounded-2xl border border-black/[0.09] bg-[#f5f5f3] px-4 py-2.5 transition-all focus-within:border-[#910000] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#910000]/10">
                      <label htmlFor="direct-message-input" className="sr-only">
                        Message {selectedContact.name}
                      </label>
                      <textarea
                        ref={textareaRef}
                        id="direct-message-input"
                        rows={1}
                        value={draft}
                        onChange={(e) => {
                          setDraft(e.target.value);
                          if (sendError) setSendError("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleSend();
                          }
                        }}
                        placeholder={`Write to ${selectedContact.name.split(" ")[0]}…`}
                        disabled={sending}
                        className="max-h-40 flex-1 resize-none bg-transparent py-1 text-[15px] leading-relaxed text-[#171717] placeholder-gray-400 focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="submit"
                        disabled={sending || draft.trim().length === 0}
                        aria-label="Send message"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#910000] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#7a0000] disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-gray-400"
                      >
                        <span>{sending ? "Sending" : "Send"}</span>
                        {!sending && <ArrowUpIcon className="h-4 w-4" />}
                      </button>
                    </div>

                    {(sendError || draft.length > 4000) && (
                      <div className="mt-2 flex items-center justify-between gap-2 px-1">
                        {sendError && (
                          <p role="alert" className="text-xs font-medium text-red-700">
                            {sendError}
                          </p>
                        )}
                        {draft.length > 4000 && (
                          <span className="ml-auto text-xs text-[#910000]">
                            {draft.length.toLocaleString()} / 5,000
                          </span>
                        )}
                      </div>
                    )}
                  </form>
                </div>
              </>
            ) : (
              /* ---------------- CLEAN EMPTY FALLBACK ---------------- */
              <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                <h2 className="text-4xl leading-none text-[#171717]">Pick a conversation</h2>
                <p className="mt-2 max-w-sm text-sm text-gray-500">
                  Choose a thread from the left, or start a new message with{" "}
                  {isTeamUser ? "a member or teammate" : "the HTH team"}.
                </p>
                <button
                  type="button"
                  onClick={openNewMessage}
                  className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-[#910000] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7a0000]"
                >
                  <PlusIcon className="h-4 w-4" />
                  New message
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
