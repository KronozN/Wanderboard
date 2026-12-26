import type { FocusEvent } from "react";
import { duration, hhmm, parseHHMM } from "@/lib/engine/time";
import { timeAgo } from "@/lib/format";
import type { Entry } from "@/lib/types";

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360];

/** The standard choices, plus the current one if it isn't standard. */
const durationChoices = (current: number) =>
  [...new Set([...DURATIONS, current])].sort((a, b) => a - b);

export interface StopEditorProps {
  entry: Entry;
  dayIndex: number;
  dayCount: number;
  onPatch: (patch: Partial<Entry>) => void;
  onMoveToDay: (dayIndex: number) => void;
  onRemove: () => void;
}

export default function StopEditor({
  entry,
  dayIndex,
  dayCount,
  onPatch,
  onMoveToDay,
  onRemove,
}: StopEditorProps) {
  const { lockedAt, dur, booking, notes, reportedClosed } = entry;

  function changeStart(text: string) {
    const minutes = parseHHMM(text);
    if (minutes !== null) onPatch({ lockedAt: minutes });
  }

  /** Saves a text field on blur, and only if it changed, so typing doesn't save on every key. */
  const saveOnBlur =
    (field: "booking" | "notes") =>
    ({ target }: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (target.value !== (entry[field] ?? ""))
        onPatch({ [field]: target.value.trim() || undefined });
    };

  return (
    <details>
      <summary>Edit</summary>
      <div className="fields">
        {lockedAt !== undefined && (
          <label>
            Start time
            <input
              type="time"
              value={hhmm(lockedAt)}
              onChange={(e) => changeStart(e.target.value)}
            />
          </label>
        )}
        <label>
          Time there
          <select
            value={dur}
            onChange={(e) => onPatch({ dur: Number(e.target.value) })}
          >
            {durationChoices(dur).map((minutes) => (
              <option key={minutes} value={minutes}>
                {duration(minutes)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Day
          <select
            value={dayIndex}
            onChange={(e) => onMoveToDay(Number(e.target.value))}
          >
            {Array.from({ length: dayCount }, (_, i) => (
              <option key={i} value={i}>
                Day {i + 1}
              </option>
            ))}
          </select>
        </label>
        {/* The keys remount these uncontrolled fields when the saved value changes. */}
        <label>
          Booking reference
          <input
            key={`booking-${booking}`}
            defaultValue={booking}
            maxLength={80}
            onBlur={saveOnBlur("booking")}
          />
        </label>
        <label className="wide">
          Notes
          <textarea
            key={`notes-${notes}`}
            defaultValue={notes}
            maxLength={1000}
            rows={2}
            onBlur={saveOnBlur("notes")}
          />
        </label>
        <button
          aria-pressed={!!reportedClosed}
          onClick={() => onPatch({ reportedClosed: !reportedClosed })}
        >
          It's closed
        </button>
        <button onClick={onRemove}>Remove</button>
      </div>
      <p className="muted">
        Place details checked {timeAgo(entry.place.fetchedAt)}. Hours are for a
        regular week, so check public holidays.
      </p>
    </details>
  );
}
