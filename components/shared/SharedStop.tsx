import Hop from "@/components/planner/Hop";
import PlaceSummary from "@/components/planner/PlaceSummary";
import { hhmm } from "@/lib/engine/time";
import type { Entry } from "@/lib/types";

interface Props {
  entry: Entry;
  isFirst: boolean;
}

export default function SharedStop({ entry, isFirst }: Props) {
  const { place, start, dur, travel } = entry;
  return (
    <li>
      {!isFirst && <Hop estimate={travel} />}
      <article>
        <time>
          {hhmm(start)}–{hhmm(start + dur)}
        </time>
        <h3>{place.name}</h3>
        <PlaceSummary place={place} />
        {place.closed && (
          <p className="warn">Google lists this place as closed.</p>
        )}
      </article>
    </li>
  );
}
