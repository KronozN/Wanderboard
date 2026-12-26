import { useState } from "react";
import PlacesCredit from "@/components/PlacesCredit";
import { useAdaptation } from "@/hooks/useAdaptation";
import { useForecast } from "@/hooks/useForecast";
import { useNearbyPlaces } from "@/hooks/useNearbyPlaces";
import { useTripEditor } from "@/hooks/useTripEditor";
import { restoreVersion } from "@/lib/engine/adapt";
import { localToday } from "@/lib/engine/time";
import type { Trip } from "@/lib/types";
import AdaptPanel from "./AdaptPanel";
import DayPlan from "./DayPlan";
import DayRail from "./DayRail";
import PlanNotes from "./PlanNotes";
import RouteSketch from "./RouteSketch";
import TripHeader from "./TripHeader";
import VersionHistory from "./VersionHistory";
import WeatherSummary from "./WeatherSummary";

export default function Workspace({ trip }: { trip: Trip }) {
  const [activeDay, setActiveDay] = useState(0);
  const [adding, setAdding] = useState(false);
  const today = localToday();
  const loadPlaces = useNearbyPlaces(trip);
  const editor = useTripEditor(trip);
  const weather = useForecast(trip.location);
  const adaptation = useAdaptation({
    trip,
    forecast: weather.forecast,
    today,
    loadPlaces,
    save: editor.save,
  });

  function selectDay(index: number) {
    setActiveDay(index);
    setAdding(false);
  }

  function restore(index: number) {
    editor.save(restoreVersion(trip, index));
    adaptation.dismiss();
  }

  return (
    <>
      <TripHeader trip={trip} saveResult={editor.saveResult} />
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
          <PlanNotes notes={trip.planNotes} />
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
          <VersionHistory history={trip.history} onRestore={restore} />
        </aside>
      </div>
      <PlacesCredit />
    </>
  );
}
