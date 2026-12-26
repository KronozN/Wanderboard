import Link from "next/link";
import { useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { dayColor } from "@/lib/dayColor";
import { dateLabel } from "@/lib/engine/time";
import { plural } from "@/lib/format";
import { sumBy } from "@/lib/list";
import type { TripListing } from "@/lib/storedTrip";

export default function TripCard({ trip }: { trip: TripListing }) {
  const { deleteTrip } = useLibrary();
  const [confirming, setConfirming] = useState(false);
  const { id, name, days, travellers } = trip;
  const stops = sumBy(days, (day) => day.entries.length);
  return (
    <li>
      <div className="stripes" aria-hidden="true">
        {days.map((day, i) => (
          <i key={day.date} style={{ background: dayColor(i) }} />
        ))}
      </div>
      <h3>
        <Link href={`/trips/${id}`}>{name}</Link>
      </h3>
      <p>
        {dateLabel(days[0].date)} to {dateLabel(days.at(-1)!.date)}
      </p>
      <p className="muted">
        {plural(stops, "stop")} for {plural(travellers, "person", "people")}
      </p>
      {confirming ? (
        <p className="row">
          <span>Delete for good?</span>
          <button onClick={() => deleteTrip(id)}>Delete trip</button>
          <button onClick={() => setConfirming(false)}>Keep it</button>
        </p>
      ) : (
        <button
          onClick={() => setConfirming(true)}
          aria-label={`Delete ${name}`}
        >
          Delete
        </button>
      )}
    </li>
  );
}
