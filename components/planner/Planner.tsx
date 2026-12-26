"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import Workspace from "./Workspace";

export default function Planner({ id }: { id: string }) {
  const store = useStore();
  if (!store) return <p className="muted">Loading…</p>;

  const trip = store.trips.find((item) => item.id === id);
  if (!trip)
    return (
      <>
        <h1>Trip not found</h1>
        <p>
          Trips are stored in the browser they were made in.{" "}
          <Link href="/trips">See your trips</Link>
        </p>
      </>
    );
  return <Workspace trip={trip} />;
}
