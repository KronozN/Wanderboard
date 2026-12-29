import { useCallback, useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import PlacesCredit from "@/components/PlacesCredit";
import { useAdaptation } from "@/hooks/useAdaptation";
import { useNow } from "@/hooks/useNow";
import { useDisruptions } from "@/hooks/useDisruptions";
import { useForecast } from "@/hooks/useForecast";
import { useRoutes } from "@/hooks/useRoutes";
import type { SaveStatus } from "@/hooks/useTrip";
import { useTripEditor } from "@/hooks/useTripEditor";
import {
  applyRetiming,
  findRetimings,
  type Retiming,
} from "@/lib/engine/retime";
import { tasteFrom } from "@/lib/engine/taste";
import { isOutOfDate } from "@/lib/engine/confidence";
import { localToday } from "@/lib/engine/time";
import { searchNearby } from "@/lib/places";
import { legKey } from "@/lib/routes";
import type { Trip, TripDay } from "@/lib/types";
import AdaptPanel from "./AdaptPanel";
import DayPlan from "./DayPlan";
import DayRail from "./DayRail";
import EmailAlerts from "./EmailAlerts";
import OutOfDateNotice from "./OutOfDateNotice";
import PlanNotes from "./PlanNotes";
import RetimePanel from "./RetimePanel";
import RouteNotes from "./RouteNotes";
import RouteSketch from "./RouteSketch";
import ShareTrip from "./ShareTrip";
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
  trip: openedTrip,
  warnings,
  saveStatus,
  onSave,
  onRestore,
}: Props) {
  const [activeDay, setActiveDay] = useState(0);
  const [adding, setAdding] = useState(false);
  const { library } = useLibrary();
  const now = useNow(); // also keeps "checked … ago" and today's date current
  const today = localToday();
  const { location, radius } = openedTrip;
  const loadPlaces = useCallback(
    () => searchNearby({ centre: location, radius }),
    [location, radius],
  );
  const weather = useForecast(location);
  const { trip, routes, travel, isChecking } = useRoutes({
    trip: openedTrip,
    today,
    isReady: weather.forecast !== null || weather.error !== "",
    timeZone: weather.forecast?.timeZone,
  });
  const timeZone = weather.forecast?.timeZone;
  const disruptions = useDisruptions({ trip, today, routes, timeZone });
  const editor = useTripEditor(trip, travel, onSave);
  const adaptation = useAdaptation({
    trip,
    forecast: weather.forecast,
    today,
    travel,
    disliked: tasteFrom(library?.feedback ?? []).disliked,
    loadPlaces,
    save: onSave,
  });

  const retimings = isChecking ? [] : findRetimings(trip, travel, today);
  const isDisrupted = ({ date, entries }: TripDay) =>
    entries.some(
      (entry, i) =>
        i > 0 &&
        disruptions.byLeg.has(legKey(entries[i - 1].place, entry.place, date)),
    );
  const daysToCheck = new Set([
    ...[...adaptation.affected, ...retimings].map(({ dayIndex }) => dayIndex),
    ...trip.days.flatMap((day, i) => (isDisrupted(day) ? [i] : [])),
  ]);

  // Reloading would lose a change that isn't saved yet.
  const canRefresh =
    saveStatus === "saved" && isOutOfDate(trip.days, weather.forecast, now);

  const acceptRetiming = (retiming: Retiming) =>
    onSave(applyRetiming(trip, retiming), "Before allowing more travel time");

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
          daysToCheck={daysToCheck}
          onSelect={selectDay}
          onDropEntry={editor.moveEntry}
        />
        <DayPlan
          trip={trip}
          dayIndex={activeDay}
          routes={routes}
          disruptions={disruptions.byLeg}
          timeZone={timeZone}
          isCheckingRoutes={isChecking}
          editor={editor}
          adding={adding}
          onAddingChange={setAdding}
          loadPlaces={loadPlaces}
        />
        <aside className="side" aria-label="Checks and trip details">
          {canRefresh && <OutOfDateNotice />}
          <AdaptPanel trip={trip} today={today} adaptation={adaptation} />
          <RetimePanel retimings={retimings} onAccept={acceptRetiming} />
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
            <RouteNotes
              trip={trip}
              dayIndex={activeDay}
              today={today}
              routes={routes}
              disruptions={disruptions.search}
            />
          </section>
          {trip.days.at(-1)!.date > today && <EmailAlerts tripId={trip.id} />}
          <ShareTrip tripId={trip.id} />
          <VersionHistory versions={trip.versions} onRestore={restore} />
        </aside>
      </div>
      <PlacesCredit />
    </>
  );
}
