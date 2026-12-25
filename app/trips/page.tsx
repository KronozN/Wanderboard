"use client";
import Link from "next/link";
import { useState } from "react";
import { tripCost } from "@/lib/cost";
import { dayColor } from "@/lib/engine/schedule";
import { dateLabel, localToday } from "@/lib/engine/time";
import { deleteTrip, useStore } from "@/lib/store";
import type { Trip } from "@/lib/types";

function List({ title, trips }: { title: string; trips: Trip[] }) {
  const [asking, setAsking] = useState("");
  if (!trips.length) return null;
  return <section><h2>{title}</h2><ul className="trips">{trips.map(t => (
    <li key={t.id}>
      <div className="stripes" aria-hidden="true">{t.days.map((d, i) => <i key={d.date} style={{ background: dayColor(i) }} />)}</div>
      <h3><Link href={`/trips/${t.id}`}>{t.name}</Link></h3>
      <p>{dateLabel(t.days[0].date)} to {dateLabel(t.days.at(-1)!.date)}</p>
      <p className="muted">{t.days.reduce((s, d) => s + d.entries.length, 0)} stops, about US${tripCost(t.days, t.style).toLocaleString("en-AU")} per person</p>
      {asking === t.id
        ? <p className="row"><span>Delete for good?</span><button onClick={() => deleteTrip(t.id)}>Delete trip</button><button onClick={() => setAsking("")}>Keep it</button></p>
        : <button onClick={() => setAsking(t.id)} aria-label={`Delete ${t.name}`}>Delete</button>}
    </li>))}</ul></section>;
}
export default function Trips() {
  const store = useStore();
  if (!store) return <p className="muted">Loading…</p>;
  const today = localToday(), past = (t: Trip) => t.days.at(-1)!.date < today;
  return (
    <>
      <h1>My trips</h1>
      {!store.trips.length && <p>No trips yet. <Link href="/">Search for a destination</Link> to plan one.</p>}
      <List title="Upcoming" trips={store.trips.filter(t => !past(t))} />
      <List title="Past" trips={store.trips.filter(past)} />
      {store.trips.length > 0 && <p className="muted">Trips are stored in this browser only.</p>}
    </>
  );
}
