import { dayColor } from "@/lib/dayColor";
import { entryDropTarget } from "@/lib/drag";
import type { Affected } from "@/lib/engine/adapt";
import { dateLabel } from "@/lib/engine/time";
import type { TripDay } from "@/lib/types";

interface Props {
  days: TripDay[];
  activeDay: number;
  affected: Affected[];
  onSelect: (dayIndex: number) => void;
  onDropEntry: (entryId: string, dayIndex: number) => void;
}

export default function DayRail({
  days,
  activeDay,
  affected,
  onSelect,
  onDropEntry,
}: Props) {
  const needsCheck = (dayIndex: number) =>
    affected.some((item) => item.dayIndex === dayIndex);
  return (
    <nav className="rail" aria-label="Days">
      {days.map((day, i) => (
        <button
          key={day.date}
          aria-current={i === activeDay ? "true" : undefined}
          style={{ ["--c" as string]: dayColor(i) }}
          onClick={() => onSelect(i)}
          {...entryDropTarget((entryId) => onDropEntry(entryId, i))}
        >
          <b>Day {i + 1}</b>
          <span>{dateLabel(day.date)}</span>
          <small>
            {day.entries.length} stops
            {day.festivals.length > 0 && ", 🏮 festival"}
            {needsCheck(i) && ", check"}
          </small>
        </button>
      ))}
    </nav>
  );
}
