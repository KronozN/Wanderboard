import { confidenceOf, placeScore } from "@/lib/engine/confidence";
import { styledCost, type Style } from "@/lib/cost";
import { duration } from "@/lib/engine/time";
import { formatNumber, timeAgo } from "@/lib/format";
import type { Place } from "@/lib/types";

const SETTINGS: Record<Place["exposure"], string> = {
  indoor: "Indoors, judging by the type of place.",
  outdoor: "Outdoors, judging by the type of place.",
  unknown:
    "We can't tell if this is indoors, so we don't warn you about rain here.",
};

function describeCost(place: Place, style: Style): string {
  if (place.priceLevel === 0) return "Free, according to Google.";
  const cost = `About US$${styledCost(place, style)} per person`;
  return place.priceLevel === undefined
    ? `${cost}, our guess for this kind of place. Google lists no price.`
    : `${cost}, our estimate from Google's price level.`;
}

interface Props {
  place: Place;
  /** The official page for park closures, for places in nature. */
  parkAlerts?: string;
  style: Style;
}

/** Where each detail of a stop comes from, and how far to trust it. */
export default function StopFacts({ place, style, parkAlerts }: Props) {
  const { hours, exposure, visitMins, reviews, fetchedAt } = place;
  return (
    <details className="facts">
      <summary>
        {confidenceOf(placeScore(place))} confidence, checked{" "}
        {timeAgo(fetchedAt)}
      </summary>
      <ul>
        <li>
          {hours
            ? "Opening hours are from Google, for a regular week. Check public holidays."
            : "Google lists no opening hours."}
        </li>
        <li>{describeCost(place, style)}</li>
        <li>Visits usually take about {duration(visitMins)}, our estimate.</li>
        <li>{SETTINGS[exposure]}</li>
        <li>Rated on Google, from {formatNumber(reviews)} reviews.</li>
        {parkAlerts && (
          <li>
            We can't check for fire bans or park closures.{" "}
            <a href={parkAlerts} target="_blank" rel="noreferrer">
              See the official park alerts
            </a>
          </li>
        )}
      </ul>
    </details>
  );
}
