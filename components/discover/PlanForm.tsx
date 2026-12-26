import { useRouter } from "next/navigation";
import { useState } from "react";
import { fetchFestivals } from "@/lib/client";
import { STYLE, STYLES, type Style } from "@/lib/cost";
import { createTrip, type PlanOptions } from "@/lib/createTrip";
import { STOPS_PER_DAY } from "@/lib/engine/build";
import { addDays } from "@/lib/engine/time";
import { shortPlaceName } from "@/lib/format";
import { MAX_TRIP_DAYS } from "@/lib/parseQuery";
import type { Filters } from "@/lib/placeFilters";
import { addTrip } from "@/lib/store";
import type { Location, Pace, Place } from "@/lib/types";

const PACE_LABELS: Record<Pace, string> = {
  relaxed: "Relaxed",
  balanced: "Balanced",
  intensive: "Full",
};
const PACES = Object.keys(PACE_LABELS) as Pace[];

interface Props {
  location: Location;
  radius: number;
  places: Place[];
  filters: Filters;
  savedIds: Set<string>;
  plan: PlanOptions;
  onChange: (patch: Partial<PlanOptions>) => void;
}

export default function PlanForm({
  location,
  radius,
  places,
  filters,
  savedIds,
  plan,
  onChange,
}: Props) {
  const router = useRouter();
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState("");

  async function build() {
    setBuilding(true);
    setError("");
    const lastDay = addDays(plan.start, plan.days - 1);
    // The plan is still useful without festivals.
    const festivals = await fetchFestivals(location, plan.start, lastDay).catch(
      () => [],
    );
    const trip = createTrip({
      location,
      radius,
      places,
      vibes: filters.vibes,
      wheelchair: filters.wheelchair,
      savedIds,
      plan,
      festivals,
    });
    setBuilding(false);

    if (!trip)
      setError(
        "None of these places fit your filters. Clear a vibe or the wheelchair filter and try again.",
      );
    else if (!addTrip(trip))
      setError(
        "Your browser would not store the trip. Free up site storage or leave private browsing, then try again.",
      );
    else router.push(`/trips/${trip.id}`);
  }

  return (
    <section className="plan" aria-labelledby="plan-h">
      <h2 id="plan-h">Plan a trip to {shortPlaceName(location.label)}</h2>
      <div className="fields">
        <label>
          First day
          <input
            type="date"
            value={plan.start}
            onChange={(e) => onChange({ start: e.target.value })}
          />
        </label>
        <label>
          Days
          <select
            value={plan.days}
            onChange={(e) => onChange({ days: Number(e.target.value) })}
          >
            {Array.from({ length: MAX_TRIP_DAYS }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
        </label>
        <label>
          Pace
          <select
            value={plan.pace}
            onChange={(e) => onChange({ pace: e.target.value as Pace })}
          >
            {PACES.map((pace) => (
              <option key={pace} value={pace}>
                {PACE_LABELS[pace]}, {STOPS_PER_DAY[pace]} stops a day
              </option>
            ))}
          </select>
        </label>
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
        <label>
          Budget per person, US$ (optional)
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={plan.budget}
            onChange={(e) => onChange({ budget: e.target.value })}
          />
        </label>
        <button
          className="go"
          onClick={build}
          disabled={!plan.start || building}
        >
          {building ? "Building…" : "Build itinerary"}
        </button>
      </div>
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
