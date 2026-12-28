import type { SaveStatus } from "@/hooks/useTrip";
import { groupBudget, groupCost, pricedStops, tripCost } from "@/lib/cost";
import { dateLabel } from "@/lib/engine/time";
import { formatNumber, plural } from "@/lib/format";
import type { Trip } from "@/lib/types";

const SAVE_MESSAGES: Record<SaveStatus, string> = {
  saved: "Saved",
  saving: "Saving…",
  conflict:
    "Not saved: this trip was changed somewhere else. Showing the latest version.",
  failed: "Not saved. Your next change will try again, so keep this page open.",
};

interface Props {
  trip: Trip;
  saveStatus: SaveStatus;
}

export default function TripHeader({ trip, saveStatus }: Props) {
  const { name, days, style, travellers } = trip;
  const cost = groupCost(trip);
  const budget = groupBudget(trip);
  const overspend = budget === undefined ? 0 : cost - budget;
  const { priced, total } = pricedStops(days);
  const isProblem = saveStatus === "conflict" || saveStatus === "failed";
  return (
    <div className="trip-head">
      <div>
        <h1>{name}</h1>
        <p>
          {dateLabel(days[0].date)} to {dateLabel(days.at(-1)!.date)}. About US$
          {formatNumber(cost)} for {plural(travellers, "person", "people")}
          {travellers > 1 &&
            ` (US$${formatNumber(tripCost(days, style))} each)`}
          {budget ? `, of a US$${formatNumber(budget)} budget` : ""}.
        </p>
        {total > 0 && (
          <p className="muted">
            Costs are estimates. Google lists a price level for {priced} of{" "}
            {plural(total, "stop")}
            {priced < total && ", and we use typical prices for the rest"}.
          </p>
        )}
        {overspend > 0 && (
          <p className="banner">
            This plan is about US${formatNumber(overspend)} over your budget.
            Swap or remove pricier stops, or plan fewer days.
          </p>
        )}
      </div>
      <p role="status" className={isProblem ? "banner" : "muted"}>
        {SAVE_MESSAGES[saveStatus]}
      </p>
    </div>
  );
}
