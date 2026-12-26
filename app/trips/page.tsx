"use client";
import Link from "next/link";
import TripCard from "@/components/TripCard";
import { localToday } from "@/lib/engine/time";
import { useStore } from "@/lib/store";
import type { Trip } from "@/lib/types";

export default function Trips() {
  const store = useStore();
  if (!store) return <p className="muted">Loading…</p>;

  const today = localToday();
  const isPast = (trip: Trip) => trip.days.at(-1)!.date < today;
  return (
    <>
      <h1>My trips</h1>
      {!store.trips.length && (
        <p>
          No trips yet. <Link href="/">Search for a destination</Link> to plan
          one.
        </p>
      )}
      <TripList
        title="Upcoming"
        trips={store.trips.filter((trip) => !isPast(trip))}
      />
      <TripList title="Past" trips={store.trips.filter(isPast)} />
      {store.trips.length > 0 && (
        <p className="muted">Trips are stored in this browser only.</p>
      )}
    </>
  );
}

function TripList({ title, trips }: { title: string; trips: Trip[] }) {
  if (!trips.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <ul className="trips">
        {trips.map((trip) => (
          <TripCard key={trip.id} trip={trip} />
        ))}
      </ul>
    </section>
  );
}
