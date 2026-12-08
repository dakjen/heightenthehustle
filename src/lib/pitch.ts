/**
 * Pitch competition rules shared by the admin command center and the member pages.
 * Pure helpers only (no database), so both server and client code can import them.
 */

export type PitchPhase = "draft" | "upcoming" | "open" | "closed" | "past";

export const PHASE_LABEL: Record<PitchPhase, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  open: "Applications open",
  closed: "Applications closed",
  past: "Past",
};

export const PHASE_HELP: Record<PitchPhase, string> = {
  draft: "Only the team can see this.",
  upcoming: "Members can see it but can't apply yet.",
  open: "Members can apply now.",
  closed: "Members can see it. Applications are no longer accepted.",
  past: "The competition date has passed.",
};

type EventDates = { startDate: Date | string | null; endDate: Date | string | null };
type SettingsLike = { isPublished: boolean; applicationsOpenAt: Date | string | null; applicationsCloseAt: Date | string | null } | null | undefined;

/** A competition is past once its (end) date is before today. Undated ones are never past. */
export function isPastEvent(event: EventDates, now = new Date()): boolean {
  const last = event.endDate ?? event.startDate;
  if (!last) return false;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  return new Date(last).getTime() < startOfToday.getTime();
}

/** Photo uploads open on the day of the competition and stay open afterward. Undated competitions: never. */
export function photosOpenFor(event: EventDates): boolean {
  if (!event.startDate) return false;
  return isPastEvent(event, new Date(Date.now() + 24 * 60 * 60 * 1000));
}

/**
 * Where a competition is in its life:
 * draft (hidden) -> upcoming (visible, no applying) -> open -> closed -> past.
 * Applications open on the open date and stop on the close date. With no open
 * date set, applications stay shut.
 */
export function pitchPhase(event: EventDates, settings: SettingsLike, now = new Date()): PitchPhase {
  if (isPastEvent(event, now)) return "past";
  if (!settings?.isPublished) return "draft";
  const t = now.getTime();
  const opens = settings.applicationsOpenAt ? new Date(settings.applicationsOpenAt).getTime() : null;
  const closes = settings.applicationsCloseAt ? new Date(settings.applicationsCloseAt).getTime() : null;
  if (closes !== null && t > closes) return "closed";
  if (opens !== null && t >= opens) return "open";
  return "upcoming";
}

export const QUESTION_TYPES = [
  { value: "short", label: "Short answer" },
  { value: "long", label: "Long answer" },
  { value: "number", label: "Number" },
  { value: "money", label: "Dollar amount" },
  { value: "choice", label: "Pick one from a list" },
  { value: "yesno", label: "Yes or no" },
  { value: "file", label: "File upload" },
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number]["value"];

export function isQuestionType(v: unknown): v is QuestionType {
  return QUESTION_TYPES.some((t) => t.value === v);
}

export const APPLICATION_STATUSES = ["submitted", "accepted", "waitlisted", "declined"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_STATUS_LABEL: Record<string, string> = {
  submitted: "New",
  accepted: "Accepted",
  waitlisted: "Waitlisted",
  declined: "Declined",
};

/** What the member sees for their own application. A new one reads as "received", not "new". */
export const MEMBER_STATUS_LABEL: Record<string, string> = {
  submitted: "Received, under review",
  accepted: "Accepted",
  waitlisted: "Waitlisted",
  declined: "Not selected",
};

/** Some older records carry a status in the name, e.g. "... (upcoming)". The page decides that from the date. */
export function eventTitle(name: string): string {
  return name.replace(/\s*\((upcoming|past)\)\s*$/i, "");
}

const TZ = "America/New_York";

export function eventDate(date: Date | string | null): string {
  if (!date) return "Date to be announced";
  return new Date(date).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: TZ });
}

export function dateTime(date: Date | string | null): string {
  if (!date) return "";
  return new Date(date).toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ, timeZoneName: "short" });
}

/** Whole days from today until the date (0 = today). */
export function daysUntil(date: Date | string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.ceil((new Date(date).getTime() - today.getTime()) / 86_400_000));
}

/** "2027-03-01" + "09:00" in Eastern time -> Date. Empty date -> null. */
export function easternToDate(date: string, time = "00:00"): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const hhmm = /^\d{2}:\d{2}$/.test(time) ? time : "00:00";
  // Find the Eastern offset for that day (EST -05:00 or EDT -04:00).
  const probe = new Date(`${date}T12:00:00Z`);
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "short" }).formatToParts(probe).find((p) => p.type === "timeZoneName")?.value;
  const offset = name === "EDT" ? "-04:00" : "-05:00";
  const d = new Date(`${date}T${hhmm}:00${offset}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date -> { date: "YYYY-MM-DD", time: "HH:MM" } in Eastern time, for form inputs. */
export function dateToEastern(d: Date | string | null): { date: string; time: string } {
  if (!d) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(d));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}` };
}
