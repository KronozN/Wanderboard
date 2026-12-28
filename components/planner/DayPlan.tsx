import type { TripEditor } from "@/hooks/useTripEditor";
import { dayCost } from "@/lib/cost";
import { dayColor } from "@/lib/dayColor";
import { dayIssues } from "@/lib/engine/schedule";
import { dateLabel } from "@/lib/engine/time";
import type { RouteResult } from "@/lib/route";
import { legKey } from "@/lib/routes";
import type { Place, PlaceSearch, Trip } from "@/lib/types";
import ActivityPicker from "./ActivityPicker";
import FestivalNote from "./FestivalNote";
import StopCard from "./StopCard";

interface Props {
  trip: Trip;
  dayIndex: number;
  routes: Map<string, RouteResult>;
  /** While travel times are being looked up, it is too early to say that one is too long. */
  isCheckingRoutes: boolean;
  editor: TripEditor;
  adding: boolean;
  onAddingChange: (adding: boolean) => void;
  loadPlaces: () => Promise<PlaceSearch>;
}

export default function DayPlan({
  trip,
  dayIndex,
  routes,
  isCheckingRoutes,
  editor,
  adding,
  onAddingChange,
  loadPlaces,
}: Props) {
  const day = trip.days[dayIndex];
  const { entries, festivals, date } = day;
  const issues = dayIssues(entries, date, trip.wheelchair).filter(
    ({ kind }) => !(isCheckingRoutes && kind === "overlap"),
  );
  const usedIds = new Set(
    trip.days.flatMap(({ entries }) => entries.map((entry) => entry.place.id)),
  );

  function addPlace(place: Place) {
    editor.addPlace(dayIndex, place);
    onAddingChange(false);
  }

  return (
    <section
      className="work"
      style={{ ["--c" as string]: dayColor(dayIndex) }}
      aria-label={`Day ${dayIndex + 1}`}
    >
      <header className="ribbon">
        <h2>Day {dayIndex + 1}</h2>
        <span>{dateLabel(date)}</span>
        <span>about US${dayCost(day, trip.style)} per person</span>
      </header>
      {festivals.map((festival) => (
        <FestivalNote key={festival.name + festival.from} festival={festival} />
      ))}
      {!entries.length && (
        <p>Nothing planned. Add an activity, or keep it as a free day.</p>
      )}
      <ol className="line">
        {entries.map((entry, i) => (
          <StopCard
            key={entry.id}
            entry={entry}
            style={trip.style}
            issues={issues.filter((issue) => issue.entryId === entry.id)}
            route={
              i > 0
                ? routes.get(legKey(entries[i - 1].place, entry.place, date))
                : undefined
            }
            isFirst={i === 0}
            isLast={i === entries.length - 1}
            dayIndex={dayIndex}
            dayCount={trip.days.length}
            onPatch={(patch) => editor.patchEntry(dayIndex, entry.id, patch)}
            onShift={(offset) => editor.shiftEntry(dayIndex, entry.id, offset)}
            onMoveToDay={(toDay) => editor.moveEntry(entry.id, toDay)}
            onDropEntry={(id) => editor.moveEntry(id, dayIndex, entry.id)}
            onRemove={() => editor.removeEntry(dayIndex, entry.id)}
          />
        ))}
      </ol>
      {adding ? (
        <ActivityPicker
          loadPlaces={loadPlaces}
          usedIds={usedIds}
          wheelchair={trip.wheelchair}
          onPick={addPlace}
          onClose={() => onAddingChange(false)}
        />
      ) : (
        <button className="go sticky" onClick={() => onAddingChange(true)}>
          Add an activity
        </button>
      )}
    </section>
  );
}
