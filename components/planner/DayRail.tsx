import { dayColor } from "@/lib/dayColor";
import { entryDropTarget } from "@/lib/drag";
import { dateLabel } from "@/lib/engine/time";
import { plural } from "@/lib/format";
import type { TripDay } from "@/lib/types";

interface Props {
  days: TripDay[];
  activeDay: number;
  /** Indexes of days with something to look at. */
  daysToCheck?: Set<number>;
  onSelect: (dayIndex: number) => void;
  /** Left out when the trip can only be viewed. */
  onDropEntry?: (entryId: string, dayIndex: number) => void;
}

export default function DayRail({
  days,
  activeDay,
  daysToCheck,
  onSelect,
  onDropEntry,
}: Props) {
  return (
    <nav className="rail" aria-label="Days">
      {days.map((day, i) => (
        <button
          key={day.date}
          aria-current={i === activeDay ? "true" : undefined}
          style={{ ["--c" as string]: dayColor(i) }}
          onClick={() => onSelect(i)}
          {...(onDropEntry &&
            entryDropTarget((entryId) => onDropEntry(entryId, i)))}
        >
          <b>Day {i + 1}</b>
          <span>{dateLabel(day.date)}</span>
          <small>
            {plural(day.entries.length, "stop")}
            {day.festivals.length > 0 && ", 🏮 festival"}
            {daysToCheck?.has(i) && ", check"}
          </small>
        </button>
      ))}
    </nav>
  );
}
