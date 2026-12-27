import { useCallback, useState } from "react";
import PlacesCredit from "@/components/PlacesCredit";
import { useAdaptation } from "@/hooks/useAdaptation";
import { useForecast } from "@/hooks/useForecast";
import type { SaveStatus } from "@/hooks/useTrip";
import { useTripEditor } from "@/hooks/useTripEditor";
import { localToday } from "@/lib/engine/time";
import { searchNearby } from "@/lib/places";
import type { Trip } from "@/lib/types";
import AdaptPanel from "./AdaptPanel";
import DayPlan from "./DayPlan";
import DayRail from "./DayRail";
import PlanNotes from "./PlanNotes";
import RouteSketch from "./RouteSketch";
import TripHeader from "./TripHeader";
import VersionHistory from "./VersionHistory";
import WeatherSummary from "./WeatherSummary";

interface Props {
  trip: Trip;
  /** What could not be looked up when the trip was opened. */
  warnings: string[];
  saveStatus: SaveStatus;
  onSave: (trip: Trip, versionLabel?: string) => void;
  onRestore: (versionRev: number) => void;
}

export default function Workspace({
  trip,
  warnings,
  saveStatus,
  onSave,
  onRestore,
}: Props) {
  const [activeDay, setActiveDay] = useState(0);
  const [adding, setAdding] = useState(false);
  const today = localToday();
  const { location, radius } = trip;
  const loadPlaces = useCallback(
    () => searchNearby({ centre: location, radius }),
    [location, radius],
  );
  const editor = useTripEditor(trip, onSave);
  const weather = useForecast(location);
  const adaptation = useAdaptation({
    trip,
    forecast: weather.forecast,
    today,
    loadPlaces,
    save: onSave,
  });

  function selectDay(index: number) {
    setActiveDay(index);
    setAdding(false);
  }

  function restore(versionRev: number) {
    onRestore(versionRev);
    adaptation.dismiss();
  }

  return (
    <>
      <TripHeader trip={trip} saveStatus={saveStatus} />
      <div className="planner">
        <DayRail
          days={trip.days}
          activeDay={activeDay}
          affected={adaptation.affected}
          onSelect={selectDay}
          onDropEntry={editor.moveEntry}
        />
        <DayPlan
          trip={trip}
          dayIndex={activeDay}
          editor={editor}
          adding={adding}
          onAddingChange={setAdding}
          loadPlaces={loadPlaces}
        />
        <aside className="side">
          <AdaptPanel trip={trip} adaptation={adaptation} />
          <PlanNotes notes={[...(trip.planNotes ?? []), ...warnings]} />
          <WeatherSummary
            date={trip.days[activeDay].date}
            today={today}
            forecast={weather.forecast}
            error={weather.error}
          />
          <section>
            <h2>Route</h2>
            <RouteSketch days={trip.days} activeDay={activeDay} />
          </section>
          <VersionHistory versions={trip.versions} onRestore={restore} />
        </aside>
      </div>
      <PlacesCredit />
    </>
  );
}
