import { useState } from "react";
import Postcard from "@/components/Postcard";
import type { useCompare } from "@/hooks/useCompare";
import type { Style } from "@/lib/cost";
import { plural } from "@/lib/format";
import type { Place } from "@/lib/types";

const PAGE_SIZE = 24; // each photo is a billed request, so cards load in pages

interface Props {
  places: Place[];
  /** Whether there would be places to show without the filters. */
  hasUnfiltered: boolean;
  where: string;
  style: Style;
  savedIds: Set<string>;
  compare: ReturnType<typeof useCompare>;
}

export default function PlaceGrid({
  places,
  hasUnfiltered,
  where,
  style,
  savedIds,
  compare,
}: Props) {
  const [shown, setShown] = useState(PAGE_SIZE);
  const hidden = places.length - shown;
  return (
    <>
      <div className="unseen" role="status">
        <h2>
          {plural(places.length, "place")} in {where}
        </h2>
      </div>
      <div className="grid">
        {places.slice(0, shown).map((place, i) => (
          <Postcard
            key={place.id}
            place={place}
            index={i}
            where={where}
            style={style}
            saved={savedIds.has(place.id)}
            compare={{
              selected: compare.has(place.id),
              isFull: compare.isFull,
              onToggle: () => compare.toggle(place.id),
            }}
          />
        ))}
      </div>
      {hasUnfiltered && !places.length && (
        <p>No matches. Clear a filter or widen the distance.</p>
      )}
      {hidden > 0 && (
        <button className="more" onClick={() => setShown(shown + PAGE_SIZE)}>
          Show more ({hidden} left)
        </button>
      )}
    </>
  );
}
