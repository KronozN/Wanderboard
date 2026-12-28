import type { DisruptionSearch } from "@/lib/disruption";
import type { RouteResult } from "@/lib/route";
import { isRoute, legKey, timetableDate } from "@/lib/routes";
import type { Trip } from "@/lib/types";
import DisruptionCoverage from "./DisruptionCoverage";

interface Props {
  trip: Trip;
  dayIndex: number;
  today: string;
  routes: Map<string, RouteResult>;
  /** null while loading. */
  disruptions: DisruptionSearch | null;
}

/** What a traveller should know about the travel times of a day. Google requires the credit and the walking warning. */
export default function RouteNotes({
  trip,
  dayIndex,
  today,
  routes,
  disruptions,
}: Props) {
  const { date, entries } = trip.days[dayIndex];
  const results = entries
    .slice(1)
    .map((entry, i) => routes.get(legKey(entries[i].place, entry.place, date)));
  const uses = (mode: string) =>
    results.some((result) => isRoute(result) && result.mode === mode);
  const isTypical = timetableDate(date, today) !== date;
  return (
    <>
      {results.includes("failed") && (
        <p>
          Some travel times couldn't be looked up, so our own estimates are
          shown.
        </p>
      )}
      {uses("transit") && isTypical && (
        <p>
          Public transport times are typical for this weekday. The timetable for
          your date isn't out yet.
        </p>
      )}
      {uses("transit") && (
        <DisruptionCoverage search={disruptions} location={trip.location} />
      )}
      {uses("walk") && (
        <p>
          Take care on foot: walking routes may be missing pavements or
          pedestrian paths.
        </p>
      )}
      {trip.wheelchair && results.some(isRoute) && (
        <p>Routes aren't checked for wheelchair access.</p>
      )}
      {results.some(isRoute) && (
        <p className="muted">Travel times from Google Maps</p>
      )}
    </>
  );
}
