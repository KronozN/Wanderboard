"use client";
import Link from "next/link";
import MoveToAccount from "@/components/account/MoveToAccount";
import { useLibrary } from "@/components/LibraryProvider";
import TripCard from "@/components/TripCard";
import { localToday } from "@/lib/engine/time";
import type { TripListing } from "@/lib/storedTrip";

export default function Trips() {
  const { account, library, error } = useLibrary();
  if (!library) return error ? null : <p className="muted">Loading…</p>;

  const { trips } = library;
  const today = localToday();
  const isPast = (trip: TripListing) => trip.days.at(-1)!.date < today;
  return (
    <>
      <h1>My trips</h1>
      {account?.user && <MoveToAccount />}
      {!trips.length && (
        <p>
          No trips yet. <Link href="/">Search for a destination</Link> to plan
          one.
        </p>
      )}
      <TripList
        title="Upcoming"
        trips={trips.filter((trip) => !isPast(trip))}
      />
      <TripList title="Past" trips={trips.filter(isPast)} />
      {!account?.user && trips.length > 0 && (
        <p className="muted">
          Trips are stored in this browser only.
          {account?.available && (
            <>
              {" "}
              <Link href="/sign-in">Sign in</Link> to keep them in your account.
            </>
          )}
        </p>
      )}
    </>
  );
}

function TripList({ title, trips }: { title: string; trips: TripListing[] }) {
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
