import { tripCost } from "@/lib/cost";
import { dateLabel } from "@/lib/engine/time";
import { formatNumber } from "@/lib/format";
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
  const { name, days, style, budget } = trip;
  return (
    <div className="trip-head">
      <div>
        <h1>{name}</h1>
        <p>
          {dateLabel(days[0].date)} to {dateLabel(days.at(-1)!.date)}. About US$
          {formatNumber(tripCost(days, style))} per person
          {budget ? ` of a US$${formatNumber(budget)} budget` : ""}.
        </p>
      </div>
      <p role="status" className={saveResult === "saved" ? "muted" : "banner"}>
        {SAVE_MESSAGES[saveResult]}
      </p>
    </div>
  );
}
