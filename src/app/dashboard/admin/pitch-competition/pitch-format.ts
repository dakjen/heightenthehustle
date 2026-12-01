/** Display helpers shared by the pitch competition pages. */

/** Some older records carry a status in the name, e.g. "... (upcoming)". The page decides that from the date. */
export function eventTitle(name: string): string {
  return name.replace(/\s*\((upcoming|past)\)\s*$/i, "");
}

export function eventDate(date: Date | string | null): string {
  if (!date) return "Date to be announced";
  return new Date(date).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

/** Whole days from today until the date (0 = today). */
export function daysUntil(date: Date | string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.ceil((new Date(date).getTime() - today.getTime()) / 86_400_000));
}
