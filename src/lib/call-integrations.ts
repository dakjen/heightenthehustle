/**
 * Where Zoom and Google Calendar plug in. Nothing here calls an outside service yet:
 * every function is a no-op that returns null, and the rest of the app already calls
 * them at the right moments. To connect a service, fill in the function body and
 * save what it returns in the columns named below. No other file needs to change.
 */
import type { InferSelectModel } from "drizzle-orm";
import type { callSlots } from "@/db/schema";

type Slot = InferSelectModel<typeof callSlots>;

export interface VideoMeeting {
  provider: "zoom";
  meetingId: string;
  joinUrl: string;
}

/**
 * Called when the team opens a time and did not type a link.
 * Zoom: create a meeting at slot.startsAt for slot.durationMin and return it.
 * Saved to call_slots.video_provider / video_meeting_id / video_join_url.
 */
export async function createVideoMeeting(slot: Slot, title: string): Promise<VideoMeeting | null> {
  void slot;
  void title;
  return null;
}

/** Called when the team removes a time. Zoom: delete slot.videoMeetingId. */
export async function cancelVideoMeeting(slot: Slot): Promise<void> {
  void slot;
}

/**
 * Called when a call is booked (or a group call is posted).
 * slot.withUserIds are the team members on the call (see withIds in lib/calls.ts): invite each of them.
 * slot.kind "review" is the 15-minute application review meeting.
 * Google Calendar: add the event to the ONE shared "Heighten The Hustle" calendar (not each person's own),
 * with the team members on the call and the attendee invited, and return the event id.
 * Competition dates and deadlines should go on that same calendar: the portal's own view of it is /dashboard/admin/calendar.
 * Saved to call_slots.calendar_event_id (group) or call_bookings.calendar_event_id (one person).
 */
export async function addCalendarEvent(slot: Slot, title: string, attendee: { name: string; email: string } | null): Promise<string | null> {
  void slot;
  void title;
  void attendee;
  return null;
}

/** Called when a booking or a time is cancelled. Google Calendar: delete the event. */
export async function removeCalendarEvent(eventId: string | null): Promise<void> {
  void eventId;
}
