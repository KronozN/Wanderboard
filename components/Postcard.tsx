"use client";
import { useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { styledCost, type Style } from "@/lib/cost";
import { PLACE_DRAG, startDrag } from "@/lib/drag";
import { duration } from "@/lib/engine/time";
import { formatNumber } from "@/lib/format";
import type { Place, Vibe } from "@/lib/types";

const VIBE_EMOJI: Record<Vibe, string> = {
  food: "🍜",
  nature: "🌿",
  culture: "🏛️",
  city: "🌆",
};
const PRICE_LABELS = ["Free", "Low cost", "Moderate", "Pricey", "Premium"];
const TILTS = [-1.2, 0.8, -0.5, 1.1]; // degrees

const mapUrl = ({ name, id }: Place) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${id}`;

interface Props {
  place: Place;
  /** Position in the grid, which sets the card's tilt. */
  index: number;
  where: string;
  style: Style;
  saved: boolean;
  /** Leave out where places can't be compared. */
  compare?: { selected: boolean; isFull: boolean; onToggle: () => void };
}

export default function Postcard({
  place,
  index,
  where,
  style,
  saved,
  compare,
}: Props) {
  const { toggleSaved } = useLibrary();
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = photoFailed ? undefined : place.photo;
  const selected = !!compare?.selected;
  const rating = place.rating.toFixed(1);
  return (
    <article
      className={`card ${selected ? "on" : ""}`}
      style={{ ["--tilt" as string]: `${TILTS[index % TILTS.length]}deg` }}
      draggable={!!compare}
      onDragStart={(e) => startDrag(e, PLACE_DRAG, place.id, "copy")}
    >
      <div className={`art ${place.vibe}`}>
        <span aria-hidden="true">{VIBE_EMOJI[place.vibe]}</span>
        {photo && (
          <img
            src={`/api/photo?name=${encodeURIComponent(photo.name)}`}
            alt=""
            loading="lazy"
            draggable={false}
            onError={() => setPhotoFailed(true)}
          />
        )}
        {place.rating > 0 && (
          <div
            className="stamp"
            role="img"
            aria-label={`Rated ${rating} out of 5 on Google`}
          >
            {rating}
            <small>Google</small>
          </div>
        )}
      </div>
      <div className="body">
        <h3>{place.name}</h3>
        <p className="where">{place.address ?? where}</p>
        {place.blurb && <p className="blurb">{place.blurb}</p>}
        <p className="meta">
          <span>{place.vibe}</span>
          <span>{formatNumber(place.reviews)} reviews</span>
          <span>about {duration(place.visitMins)}</span>
          <span>
            {place.priceLevel !== undefined
              ? PRICE_LABELS[place.priceLevel]
              : `est. $${styledCost(place, style)}`}
          </span>
          {place.closed && <span className="alert">Listed as closed</span>}
        </p>
        <div className="row">
          <button
            aria-pressed={saved}
            onClick={() => toggleSaved(place, where)}
            aria-label={`${saved ? "Saved" : "Save"}: ${place.name}`}
          >
            {saved ? "Saved" : "Save"}
          </button>
          {compare && (
            <button
              aria-pressed={selected}
              disabled={!selected && compare.isFull}
              onClick={compare.onToggle}
              aria-label={`${selected ? "Comparing" : "Compare"}: ${place.name}`}
            >
              {selected ? "Comparing" : "Compare"}
            </button>
          )}
          <a href={mapUrl(place)} target="_blank" rel="noreferrer">
            Map
          </a>
        </div>
        {photo?.by && (
          <p className="credit">
            Photo:{" "}
            {photo.byUri ? (
              <a href={photo.byUri} target="_blank" rel="noreferrer">
                {photo.by}
              </a>
            ) : (
              photo.by
            )}
          </p>
        )}
      </div>
    </article>
  );
}
