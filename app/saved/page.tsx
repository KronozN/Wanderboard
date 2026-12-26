"use client";
import Link from "next/link";
import PlacesCredit from "@/components/PlacesCredit";
import Postcard from "@/components/Postcard";
import { useStore, type SavedPlace } from "@/lib/store";

export default function Saved() {
  const store = useStore();
  if (!store) return <p className="muted">Loading…</p>;

  const groups = Object.entries(
    Object.groupBy(store.saved, (item) => item.where),
  ) as [string, SavedPlace[]][];
  return (
    <>
      <h1>Saved places</h1>
      {!groups.length && (
        <p>
          Nothing saved yet. <Link href="/">Find somewhere to go</Link>, then
          press Save on a postcard.
        </p>
      )}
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
      {groups.length > 0 && <PlacesCredit />}
    </>
  );
}
