import { useEffect, useState } from "react";
import PlacesCredit from "@/components/PlacesCredit";
import { errorMessage } from "@/lib/client";
import { quality } from "@/lib/engine/schedule";
import { duration } from "@/lib/engine/time";
import type { Place, PlaceSearch } from "@/lib/types";

const MAX_RESULTS = 12;

function findMatches(
  places: Place[],
  usedIds: Set<string>,
  filter: string,
): Place[] {
  const text = filter.toLowerCase();
  return places
    .filter(
      ({ id, closed, name, vibe }) =>
        !usedIds.has(id) &&
        !closed &&
        `${name} ${vibe}`.toLowerCase().includes(text),
    )
    .sort((a, b) => quality(b) - quality(a))
    .slice(0, MAX_RESULTS);
}

/** For places without a confirmed wheelchair entrance. */
const describeAccess = ({ wheelchair }: Place) =>
  wheelchair === false
    ? "entrance not wheelchair accessible"
    : "wheelchair access not confirmed";

interface Props {
  loadPlaces: () => Promise<PlaceSearch>;
  usedIds: Set<string>;
  /** Whether the trip needs wheelchair access. */
  wheelchair: boolean;
  onPick: (place: Place) => void;
  onClose: () => void;
}

export default function ActivityPicker({
  loadPlaces,
  usedIds,
  wheelchair,
  onPick,
  onClose,
}: Props) {
  const [nearby, setNearby] = useState<PlaceSearch | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    loadPlaces()
      .then(setNearby)
      .catch((e) => setError(errorMessage(e)));
  }, [loadPlaces]);

  function renderResults() {
    if (error) return <p role="alert">{error}</p>;
    if (!nearby) return <p className="muted">Loading nearby places…</p>;
    const matches = findMatches(nearby.places, usedIds, filter);
    if (!matches.length) return <p>No matching places nearby.</p>;
    return (
      <ul>
        {matches.map((place) => (
          <li key={place.id}>
            <button onClick={() => onPick(place)}>
              <b>{place.name}</b>
              <span>
                {place.vibe}, {place.rating.toFixed(1)}, about{" "}
                {duration(place.visitMins)}
                {!place.hours && ", hours not published"}
                {wheelchair &&
                  !place.wheelchair &&
                  `, ${describeAccess(place)}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className="picker" aria-label="Add an activity">
      <div className="row">
        <input
          autoFocus
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by name or vibe"
          aria-label="Filter places"
        />
        <button onClick={onClose}>Cancel</button>
      </div>
      {nearby?.warnings.map((warning) => (
        <p key={warning} role="status">
          {warning}
        </p>
      ))}
      {renderResults()}
      <PlacesCredit />
    </section>
  );
}
