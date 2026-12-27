"use client";
import Link from "next/link";
import PlacesCredit from "@/components/PlacesCredit";
import Postcard from "@/components/Postcard";
import { useSavedPlaces, type SavedPlaceDetails } from "@/hooks/useSavedPlaces";

export default function Saved() {
  const { places, error, reload } = useSavedPlaces();
  return (
    <>
      <h1>Saved places</h1>
      {error && (
        <div className="banner" role="alert">
          <p>Your saved places could not be loaded. {error}</p>
          <button onClick={reload}>Try again</button>
        </div>
      )}
      {places ? (
        <SavedPlaces places={places} />
      ) : (
        !error && <p className="muted">Loading…</p>
      )}
    </>
  );
}

function SavedPlaces({ places }: { places: SavedPlaceDetails[] }) {
  if (!places.length)
    return (
      <p>
        Nothing saved yet. <Link href="/">Find somewhere to go</Link>, then
        press Save on a postcard.
      </p>
    );

  const groups = Object.entries(
    Object.groupBy(places, (item) => item.where),
  ) as [string, SavedPlaceDetails[]][];
  return (
    <>
      {groups.map(([where, items]) => (
        <section key={where}>
          <h2>{where}</h2>
          <div className="grid">
            {items.map(({ place }, i) => (
              <Postcard
                key={place.id}
                place={place}
                index={i}
                where={where}
                style="comfort"
                saved
              />
            ))}
          </div>
        </section>
      ))}
      <PlacesCredit />
    </>
  );
}
