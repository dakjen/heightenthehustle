'use client';

import { useState } from 'react';

interface CreateEventModalProps {
  onAdd: (event: { name: string; description?: string; startDate?: Date }) => void;
  onClose: () => void;
  error?: string;
  saving?: boolean;
}

const fieldClass = "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-[#910000] focus:outline-none focus:ring-1 focus:ring-[#910000]";

export default function CreateEventModal({ onAdd, onClose, error, saving }: CreateEventModalProps) {
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    // Noon Eastern, so the day never slips when shown in another time zone.
    onAdd({ name, description, startDate: date ? new Date(`${date}T12:00:00-05:00`) : undefined });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="new-competition-title" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 id="new-competition-title" className="text-3xl text-gray-900">New pitch competition</h3>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-gray-800">
            Name
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="2027 Deanwood Pitch Competition" className={fieldClass} />
          </label>
          <label className="block text-sm font-medium text-gray-800">
            Date <span className="font-normal text-[#606060]">(leave blank if not set yet)</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
          </label>
          <label className="block text-sm font-medium text-gray-800">
            Details <span className="font-normal text-[#606060]">(optional: time, place)</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={fieldClass} />
          </label>
          {error && <p role="alert" className="rounded-lg bg-[#f6e9e9] px-3 py-2 text-sm text-[#910000]">{error}</p>}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 rounded-lg border-2 border-gray-300 px-4 py-2.5 font-semibold text-gray-800 hover:bg-gray-100">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 rounded-lg bg-[#910000] px-4 py-2.5 font-semibold text-white hover:bg-[#7a0000] disabled:opacity-60">
              {saving ? "Saving…" : "Add competition"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
