import { useState } from "react";
import PlacesCredit from "@/components/PlacesCredit";
import DayRail from "@/components/planner/DayRail";
import FestivalNote from "@/components/planner/FestivalNote";
import RouteSketch from "@/components/planner/RouteSketch";
import WeatherSummary from "@/components/planner/WeatherSummary";
import { useForecast } from "@/hooks/useForecast";
import type { OpenedSharedTrip } from "@/hooks/useSharedTrip";
import { dayColor } from "@/lib/dayColor";
import { dateLabel, localToday } from "@/lib/engine/time";
import SharedStop from "./SharedStop";

/** A trip that can be looked at but not changed. Travel times are our estimates: looking up real ones is billed. */
export default function SharedPlan({ trip }: { trip: OpenedSharedTrip }) {
  const [activeDay, setActiveDay] = useState(0);
  const { forecast, error } = useForecast(trip.location);
  const { name, days, warnings } = trip;
  const { date, entries, festivals } = days[activeDay];
  return (
    <>
      <div className="trip-head">
        <div>
          <h1>{name}</h1>
          <p>
            {dateLabel(days[0].date)} to {dateLabel(days.at(-1)!.date)}.
          </p>
          <p className="muted">
            Shared with you to view. Plans can change, so open the link again
            before you go.
          </p>
        </div>
      </div>
      <div className="planner">
        <DayRail days={days} activeDay={activeDay} onSelect={setActiveDay} />
        <section
          className="work"
          style={{ ["--c" as string]: dayColor(activeDay) }}
          aria-label={`Day ${activeDay + 1}`}
        >
          <header className="ribbon">
            <h2>Day {activeDay + 1}</h2>
            <span>{dateLabel(date)}</span>
          </header>
          {festivals.map((festival) => (
            <FestivalNote
              key={festival.name + festival.from}
              festival={festival}
            />
          ))}
          {!entries.length && <p>Nothing planned.</p>}
          <ol className="line">
            {entries.map((entry, i) => (
              <SharedStop key={entry.id} entry={entry} isFirst={i === 0} />
            ))}
          </ol>
        </section>
        <aside className="side" aria-label="Weather and route">
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          <WeatherSummary
            date={date}
            today={localToday()}
            forecast={forecast}
            error={error}
          />
          <section>
            <h2>Route</h2>
            <RouteSketch days={days} activeDay={activeDay} />
          </section>
        </aside>
      </div>
      <PlacesCredit />
    </>
  );
}
