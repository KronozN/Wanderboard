"use client";
import Link from "next/link";
import { useSharedTrip } from "@/hooks/useSharedTrip";
import SharedPlan from "./SharedPlan";

export default function SharedTripView({ token }: { token: string }) {
  const { trip, missing, error, reload } = useSharedTrip(token);
  if (missing)
    return (
      <>
        <h1>This link doesn't work</h1>
        <p>
          The trip's owner may have stopped sharing it. Ask them for a new link,
          or <Link href="/plan">plan your own trip</Link>.
        </p>
      </>
    );
  if (error)
    return (
      <div className="banner" role="alert">
        <p>This trip could not be loaded. {error}</p>
        <button onClick={reload}>Try again</button>
      </div>
    );
  return trip ? <SharedPlan trip={trip} /> : <p className="muted">Loading…</p>;
}
