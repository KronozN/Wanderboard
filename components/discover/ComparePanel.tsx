"use client";
import { useState, type DragEvent } from "react";
import { MAX_COMPARED, type useCompare } from "@/hooks/useCompare";
import { styledCost, type Style } from "@/lib/cost";
import { isDragging, PLACE_DRAG } from "@/lib/drag";
import { duration, openDaysPerWeek } from "@/lib/engine/time";
import { formatNumber } from "@/lib/format";
import { distanceKm, type Coordinates } from "@/lib/geo";
import type { Place } from "@/lib/types";

interface Row {
  label: string;
  show: (place: Place) => string;
  /** Rows without a ranking have no best value. */
  ranking?: { value: (place: Place) => number; best: "max" | "min" };
}

function costLabel(place: Place, style: Style): string {
  const cost = styledCost(place, style);
  return cost ? `$${cost}` : "Free";
}

function openingLabel(place: Place): string {
  const days = openDaysPerWeek(place);
  return days === undefined ? "Not published" : `${days} days a week`;
}

function wheelchairLabel({ wheelchair }: Place): string {
  if (wheelchair === undefined) return "Not published";
  return wheelchair ? "Yes" : "No";
}

const buildRows = (centre: Coordinates, style: Style): Row[] => [
  {
    label: "Google rating",
    show: (place) => place.rating.toFixed(1),
    ranking: { value: (place) => place.rating, best: "max" },
  },
  {
    label: "Reviews",
    show: (place) => formatNumber(place.reviews),
    ranking: { value: (place) => place.reviews, best: "max" },
  },
  {
    label: "Est. cost per person",
    show: (place) => costLabel(place, style),
    ranking: { value: (place) => styledCost(place, style), best: "min" },
  },
  {
    label: "From centre",
    show: (place) => `${distanceKm(centre, place).toFixed(1)} km`,
    ranking: { value: (place) => distanceKm(centre, place), best: "min" },
  },
  { label: "Category", show: (place) => place.vibe },
  {
    label: "Setting",
    show: ({ exposure }) => (exposure === "unknown" ? "Not known" : exposure),
  },
  { label: "Typical visit", show: (place) => duration(place.visitMins) },
  { label: "Opening", show: openingLabel },
  { label: "Wheelchair entrance", show: wheelchairLabel },
];

/** The id of the single best place in a row. Ties have no winner. */
function findWinner({ ranking }: Row, places: Place[]): string | undefined {
  if (!ranking || places.length < 2) return undefined;
  const best = Math[ranking.best](...places.map(ranking.value));
  const winners = places.filter((place) => ranking.value(place) === best);
  return winners.length === 1 ? winners[0].id : undefined;
}

interface Props {
  compare: ReturnType<typeof useCompare>;
  centre: Coordinates;
  style: Style;
}

export default function ComparePanel({ compare, centre, style }: Props) {
  const { items } = compare;
  const [isDropTarget, setIsDropTarget] = useState(false);

  function handleDragOver(event: DragEvent) {
    if (!isDragging(event, PLACE_DRAG)) return;
    event.preventDefault();
    setIsDropTarget(true);
  }
  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDropTarget(false);
    compare.add(event.dataTransfer.getData(PLACE_DRAG));
  }

  return (
    <aside
      className={`cmp ${isDropTarget ? "over" : ""}`}
      aria-label="Compare places"
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDropTarget(false)}
      onDrop={handleDrop}
    >
      {items.length > 0 && (
        <div className="cmp-top">
          <h2>
            Compare {items.length} of {MAX_COMPARED}
          </h2>
          <button onClick={compare.clear}>Clear</button>
        </div>
      )}
      {items.length < 2 && (
        <p>
          {items.length
            ? "Add another postcard to compare."
            : "Drag postcards here to compare them, or use their Compare button."}
        </p>
      )}
      {items.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <td />
                {items.map((place, i) => (
                  <th key={place.id} scope="col">
                    {place.name}
                    <span className="tools">
                      <button
                        disabled={i === 0}
                        onClick={() => compare.move(place.id, -1)}
                        aria-label={`Move ${place.name} left`}
                      >
                        ←
                      </button>
                      <button
                        disabled={i === items.length - 1}
                        onClick={() => compare.move(place.id, 1)}
                        aria-label={`Move ${place.name} right`}
                      >
                        →
                      </button>
                      <button
                        onClick={() => compare.remove(place.id)}
                        aria-label={`Remove ${place.name}`}
                      >
                        ×
                      </button>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {buildRows(centre, style).map((row) => (
                <CompareRow key={row.label} row={row} places={items} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </aside>
  );
}

function CompareRow({ row, places }: { row: Row; places: Place[] }) {
  const winner = findWinner(row, places);
  return (
    <tr>
      <th scope="row">{row.label}</th>
      {places.map((place) => (
        <td key={place.id} className={place.id === winner ? "best" : ""}>
          {row.show(place)}
          {place.id === winner && <em>Best</em>}
        </td>
      ))}
    </tr>
  );
}
