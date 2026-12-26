import { groupBudget, groupCost, tripCost } from "@/lib/cost";
import { dateLabel } from "@/lib/engine/time";
import { formatNumber, plural } from "@/lib/format";
import type { SaveResult } from "@/lib/store";
import type { Trip } from "@/lib/types";

const SAVE_MESSAGES: Record<SaveResult, string> = {
  saved: "Saved",
  conflict:
    "Not saved: this trip changed in another tab. Showing the latest version.",
  failed: "Not saved: browser storage is full or blocked.",
};

interface Props {
  trip: Trip;
  saveResult: SaveResult;
}

export default function TripHeader({ trip, saveResult }: Props) {
  const { name, days, style, travellers } = trip;
  const cost = groupCost(trip);
  const budget = groupBudget(trip);
  const overspend = budget === undefined ? 0 : cost - budget;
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
        {overspend > 0 && (
          <p className="banner">
            This plan is about US${formatNumber(overspend)} over your budget.
            Swap or remove pricier stops, or plan fewer days.
          </p>
        )}
      </div>
      <p role="status" className={saveResult === "saved" ? "muted" : "banner"}>
        {SAVE_MESSAGES[saveResult]}
      </p>
    </div>
  );
}
