import { useState, type FormEvent } from "react";
import PlanFields from "@/components/PlanFields";
import { NOT_STORED, useOpenTrip } from "@/hooks/useOpenTrip";
import { fetchFestivals } from "@/lib/client";
import { STYLE, STYLES, type Style } from "@/lib/cost";
import { createTrip, type PlanOptions } from "@/lib/createTrip";
import { lastDayOf } from "@/lib/engine/time";
import { shortPlaceName } from "@/lib/format";
import type { Filters } from "@/lib/placeFilters";
import type { Location, Place } from "@/lib/types";

interface Props {
  location: Location;
  radius: number;
  places: Place[];
  /** Gaps in the place search, to note on the trip. */
  placeWarnings: string[];
  filters: Filters;
  savedIds: Set<string>;
  plan: PlanOptions;
  onChange: (patch: Partial<PlanOptions>) => void;
}

export default function PlanForm({
  location,
  radius,
  places,
  placeWarnings,
  filters,
  savedIds,
  plan,
  onChange,
}: Props) {
  const openTrip = useOpenTrip();
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState("");

  async function build(event: FormEvent) {
    event.preventDefault();
    setBuilding(true);
    setError("");
    const lastDay = lastDayOf(plan.start, plan.days);
    const festivals = await fetchFestivals(location, plan.start, lastDay);
    const trip = createTrip({
      location,
      radius,
      places,
      vibes: filters.vibes,
      wheelchair: filters.wheelchair,
      savedIds,
      plan,
      festivals: festivals.events,
      planNotes: [...placeWarnings, ...festivals.warnings],
    });
    setBuilding(false);

    if (!trip)
      setError(
        "None of these places fit your filters. Clear a vibe or the wheelchair filter and try again.",
      );
    else if (!openTrip(trip)) setError(NOT_STORED);
  }

  return (
    <section className="plan" aria-labelledby="plan-h">
      <h2 id="plan-h">Plan a trip to {shortPlaceName(location.label)}</h2>
      <form className="fields" onSubmit={build}>
        <PlanFields plan={plan} onChange={onChange} />
        <label>
          Style
          <select
            value={plan.style}
            onChange={(e) => onChange({ style: e.target.value as Style })}
          >
            {STYLES.map((style) => (
              <option key={style} value={style}>
                {STYLE[style].label}
              </option>
            ))}
          </select>
        </label>
        <button className="go" disabled={!plan.start || building}>
          {building ? "Building…" : "Build itinerary"}
        </button>
      </form>
      <p className="muted">
        Uses the vibe and wheelchair filters above, and puts saved places first.
      </p>
      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
