'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createPitchCompetitionEvent } from "./server-actions";
import CreateEventModal from "./CreateEventModal";

/** "New competition" button for the dashboard header. Opens the create form and refreshes the page on save. */
export default function CreateEventButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdd(event: { name: string; description?: string; startDate?: Date }) {
    setSaving(true);
    setError("");
    try {
      await createPitchCompetitionEvent(event);
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the competition. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start sm:self-auto rounded-lg bg-[#910000] px-5 py-2.5 font-semibold text-white shadow-md hover:bg-[#7a0000] transition-colors"
      >
        New competition
      </button>
      {open && <CreateEventModal onAdd={handleAdd} onClose={() => setOpen(false)} error={error} saving={saving} />}
    </>
  );
}
