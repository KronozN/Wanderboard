"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import AdaptPanel from "./AdaptPanel";
import RouteSketch from "./RouteSketch";
import { getJSON } from "@/lib/client";
import { dayCost, tripCost } from "@/lib/cost";
import { applyProposal, findAffected, propose, RAIN, restoreVersion, type Proposal } from "@/lib/engine/adapt";
import { dayColor, dayIssues, newEntry, quality, reflow } from "@/lib/engine/schedule";
import { dateLabel, duration, hhmm, localToday, parseHHMM } from "@/lib/engine/time";
import { saveTrip, useStore } from "@/lib/store";
import type { Entry, Festival, Forecast, Place, Trip, TripDay } from "@/lib/types";

const ago = (iso: string) => { const h = Math.floor((Date.now() - +new Date(iso)) / 36e5); return h < 1 ? "under an hour ago" : h < 48 ? `${h} h ago` : `${Math.floor(h / 24)} days ago`; };

export default function Planner({ id }: { id: string }) {
  const store = useStore(), trip = store?.trips.find(t => t.id === id);
  if (!store) return <p className="muted">Loading…</p>;
  if (!trip) return <><h1>Trip not found</h1><p>Trips are stored in the browser they were made in. <Link href="/trips">See your trips</Link></p></>;
  return <Workspace trip={trip} />;
}

function Workspace({ trip }: { trip: Trip }) {
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState("Saved");
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [weatherError, setWeatherError] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const pool = useRef<Place[] | null>(null);
  const day = trip.days[active], today = localToday();
  const { lat, lng } = trip.location;

  useEffect(() => {
    const ac = new AbortController();
    getJSON<Forecast>(`/api/weather?lat=${lat}&lng=${lng}`, ac.signal).then(setForecast).catch(e => e.name !== "AbortError" && setWeatherError("Forecast unavailable right now, so weather isn't being checked."));
    return () => ac.abort();
  }, [lat, lng]);
  const affected = useMemo(() => findAffected(trip, forecast, today), [trip, forecast, today]);

  function save(next: Trip): boolean {
    const r = saveTrip(next);
    setStatus(r === "saved" ? "Saved" : r === "conflict" ? "Not saved: this trip changed in another tab. Showing the latest version." : "Not saved: browser storage is full or blocked.");
    return r === "saved";
  }
  const saveDays = (f: (days: TripDay[]) => TripDay[]) => save({ ...trip, days: f(trip.days).map(d => ({ ...d, entries: reflow(d.entries, d.date) })) });
  const setEntries = (i: number, f: (es: Entry[]) => Entry[]) => saveDays(ds => ds.map((d, j) => (j === i ? { ...d, entries: f(d.entries) } : d)));
  const patch = (eid: string, p: Partial<Entry>) => setEntries(active, es => es.map(e => (e.id === eid ? { ...e, ...p } : e)));
  const shift = (eid: string, by: number) => setEntries(active, es => { const a = [...es], i = a.findIndex(e => e.id === eid), j = i + by; if (j < 0 || j >= a.length) return es; [a[i], a[j]] = [a[j], a[i]]; return a; });
  /** Moves an entry to another day, or in front of `before` when dropped on it. */
  function moveTo(eid: string, to: number, before?: string) {
    const moving = trip.days.flatMap(d => d.entries).find(e => e.id === eid);
    if (!moving || eid === before) return;
    saveDays(ds => ds.map((d, i) => {
      const es = d.entries.filter(e => e.id !== eid);
      if (i === to) { const at = before ? es.findIndex(e => e.id === before) : es.length; es.splice(at < 0 ? es.length : at, 0, moving); }
      return { ...d, entries: es };
    }));
  }
  async function places() {
    return (pool.current ??= (await getJSON<{ places: Place[] }>(`/api/places?lat=${lat}&lng=${lng}&radius=${trip.radius}`)).places);
  }
  async function check() {
    setBusy(true); setError("");
    try {
      const sources = [...(affected.some(a => a.trigger === "rain" || a.trigger === "severe") && forecast ? [forecast.source] : []), "Google Places"];
      setProposal(propose(trip, affected, await places(), sources));
    } catch (e) { setError(`Couldn't look for alternatives. ${(e as Error).message}`); }
    setBusy(false);
  }
  function apply(picks: Record<string, string>) {
    const r = applyProposal(trip, proposal!, picks);
    if (!r.ok) return setError(r.error);
    if (save(r.trip)) { setProposal(null); setError(""); }
  }

  const issues = dayIssues(day.entries, day.date, trip.wheelchair);
  const hours = forecast?.days[day.date]?.filter(w => w.h >= 8 && w.h <= 21), wet = hours?.filter(w => w.prob >= RAIN.prob && w.mm >= RAIN.mm);
  const total = tripCost(trip.days, trip.style);
  return (
    <>
      <div className="trip-head">
        <div><h1>{trip.name}</h1><p>{dateLabel(trip.days[0].date)} to {dateLabel(trip.days.at(-1)!.date)}. About US${total.toLocaleString("en-AU")} per person{trip.budget ? ` of a US$${trip.budget.toLocaleString("en-AU")} budget` : ""}.</p></div>
        <p role="status" className={status === "Saved" ? "muted" : "banner"}>{status}</p>
      </div>
      <div className="planner">
        <nav className="rail" aria-label="Days">{trip.days.map((d, i) => (
          <button key={d.date} aria-current={i === active ? "true" : undefined} style={{ ["--c" as string]: dayColor(i) }} onClick={() => { setActive(i); setAdding(false); }}
            onDragOver={e => e.dataTransfer.types.includes("text/entry") && e.preventDefault()} onDrop={e => { e.preventDefault(); moveTo(e.dataTransfer.getData("text/entry"), i); }}>
            <b>Day {i + 1}</b><span>{dateLabel(d.date)}</span><small>{d.entries.length} stops{d.festivals.length ? ", 🏮 festival" : ""}{affected.some(a => a.dayIndex === i) ? ", check" : ""}</small>
          </button>))}</nav>

        <section className="work" style={{ ["--c" as string]: dayColor(active) }} aria-label={`Day ${active + 1}`}>
          <header className="ribbon"><h2>Day {active + 1}</h2><span>{dateLabel(day.date)}</span><span>about US${dayCost(day.entries.map(e => e.place), trip.style)}</span></header>
          {day.festivals.map(f => <Lantern key={f.name + f.from} f={f} />)}
          {!day.entries.length && <p>Nothing planned. Add an activity, or keep it as a free day.</p>}
          <ol className="line">{day.entries.map((e, i) => (
            <li key={e.id} className={e.done ? "done" : ""} onDragOver={ev => ev.dataTransfer.types.includes("text/entry") && ev.preventDefault()} onDrop={ev => { ev.preventDefault(); moveTo(ev.dataTransfer.getData("text/entry"), active, e.id); }}>
              {i > 0 && <p className="hop">about {e.travel} min to get there</p>}
              <article>
                <div className="stop-head" draggable onDragStart={ev => { ev.dataTransfer.setData("text/entry", e.id); ev.dataTransfer.effectAllowed = "move"; }}>
                  <time>{hhmm(e.start)}–{hhmm(e.start + e.dur)}</time><h3>{e.place.name}</h3>
                </div>
                <p className="muted">{e.place.vibe}{e.place.exposure !== "unknown" && `, ${e.place.exposure}`}{e.place.address && `, ${e.place.address}`}</p>
                {issues.filter(x => x.entryId === e.id).map(x => <p key={x.kind} className="warn">{x.msg}</p>)}
                {!e.place.hours && <p className="muted">Opening hours aren't published. Check before you go.</p>}
                {e.booking && <p>Booking: {e.booking}</p>}
                {e.notes && <p className="note">{e.notes}</p>}
                <div className="row">
                  <button onClick={() => shift(e.id, -1)} disabled={!i} aria-label={`Move ${e.place.name} earlier`}>↑</button>
                  <button onClick={() => shift(e.id, 1)} disabled={i === day.entries.length - 1} aria-label={`Move ${e.place.name} later`}>↓</button>
                  <button aria-pressed={e.lockedAt !== undefined} onClick={() => patch(e.id, { lockedAt: e.lockedAt === undefined ? e.start : undefined })} aria-label={`Lock time of ${e.place.name}`}>{e.lockedAt === undefined ? "Lock time" : "Locked"}</button>
                  <button aria-pressed={!!e.done} onClick={() => patch(e.id, { done: !e.done })} aria-label={`Mark ${e.place.name} done`}>Done</button>
                </div>
                <details><summary>Edit</summary><div className="fields">
                  {e.lockedAt !== undefined && <label>Start time<input type="time" value={hhmm(e.lockedAt)} onChange={ev => { const m = parseHHMM(ev.target.value); if (m !== null) patch(e.id, { lockedAt: m }); }} /></label>}
                  <label>Time there<select value={e.dur} onChange={ev => patch(e.id, { dur: +ev.target.value })}>{[...new Set([15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, e.dur])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{duration(m)}</option>)}</select></label>
                  <label>Day<select value={active} onChange={ev => moveTo(e.id, +ev.target.value)}>{trip.days.map((_, j) => <option key={j} value={j}>Day {j + 1}</option>)}</select></label>
                  <label>Booking reference<input key={`b${e.booking}`} defaultValue={e.booking} maxLength={80} onBlur={ev => ev.target.value !== (e.booking ?? "") && patch(e.id, { booking: ev.target.value.trim() || undefined })} /></label>
                  <label className="wide">Notes<textarea key={`n${e.notes}`} defaultValue={e.notes} maxLength={1000} rows={2} onBlur={ev => ev.target.value !== (e.notes ?? "") && patch(e.id, { notes: ev.target.value.trim() || undefined })} /></label>
                  <button aria-pressed={!!e.reportedClosed} onClick={() => patch(e.id, { reportedClosed: !e.reportedClosed })}>It's closed</button>
                  <button onClick={() => setEntries(active, es => es.filter(x => x.id !== e.id))}>Remove</button>
                </div><p className="muted">Place details checked {ago(e.place.fetchedAt)}. Hours are for a regular week, so check public holidays.</p></details>
              </article>
            </li>))}</ol>
          {adding ? <Picker load={places} used={new Set(trip.days.flatMap(d => d.entries.map(e => e.place.id)))} onPick={p => { setEntries(active, es => [...es, newEntry(p)]); setAdding(false); }} onClose={() => setAdding(false)} />
            : <button className="go sticky" onClick={() => setAdding(true)}>Add an activity</button>}
        </section>

        <aside className="side">
          <AdaptPanel trip={trip} affected={affected} proposal={proposal} busy={busy} error={error} onCheck={check} onApply={apply} onReject={() => { setProposal(null); setError(""); }} />
          <section><h2>Weather</h2>
            <p>{weatherError || (!forecast ? "Checking the forecast…" : day.date < today ? "This day has passed." : !hours?.length ? "Too far ahead for a forecast. It appears about two weeks before." : wet?.length ? `Rain likely between ${hhmm(wet[0].h * 60)} and ${hhmm((wet.at(-1)!.h + 1) * 60)}.` : "No significant rain expected between 08:00 and 22:00.")}</p>
            {forecast && <p className="muted">Open-Meteo, updated {ago(forecast.fetchedAt)}.</p>}
          </section>
          <section><h2>Route</h2><RouteSketch days={trip.days} active={active} /></section>
          {trip.history.length > 0 && <section><h2>Earlier versions</h2><ul className="history">{trip.history.map((v, i) => <li key={v.at}><span>{v.label}<br /><small>{new Date(v.at).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}</small></span><button onClick={() => { save(restoreVersion(trip, i)); setProposal(null); }}>Restore</button></li>).reverse()}</ul></section>}
        </aside>
      </div>
    </>
  );
}

function Lantern({ f }: { f: Festival }) {
  return (
    <details className="fest"><summary>🏮 {f.name}{f.recurring && " (dates not confirmed)"}</summary>
      <p>{f.blurb}</p>
      <p>{f.recurring ? `Usually falls between ${f.from} and ${f.to} (month-day). This year's dates have not been verified.` : `${dateLabel(f.from)}${f.to !== f.from ? ` to ${dateLabel(f.to)}` : ""}`}{f.venue && `, ${f.venue}`}.</p>
      <p className="muted">Source: {f.source ?? "unknown"}. {f.checkedAt ? `Checked ${ago(f.checkedAt)}.` : "Not checked against an official source."}</p>
      {f.url && <a href={f.url} target="_blank" rel="noreferrer">Event details and tickets</a>}
    </details>
  );
}

function Picker({ load, used, onPick, onClose }: { load: () => Promise<Place[]>; used: Set<string>; onPick: (p: Place) => void; onClose: () => void }) {
  const [all, setAll] = useState<Place[] | null>(null), [q, setQ] = useState(""), [err, setErr] = useState("");
  const loader = useRef(load);
  useEffect(() => { loader.current().then(setAll).catch(e => setErr(e.message)); }, []);
  const list = all?.filter(p => !used.has(p.id) && !p.closed && `${p.name} ${p.vibe}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => quality(b) - quality(a)).slice(0, 12);
  return (
    <section className="picker" aria-label="Add an activity">
      <div className="row"><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Filter by name or vibe" aria-label="Filter places" /><button onClick={onClose}>Cancel</button></div>
      {err ? <p role="alert">{err}</p> : !list ? <p className="muted">Loading nearby places…</p> : !list.length ? <p>No matching places nearby.</p>
        : <ul>{list.map(p => <li key={p.id}><button onClick={() => onPick(p)}><b>{p.name}</b><span>{p.vibe}, {p.rating.toFixed(1)}, about {duration(p.visitMins)}</span></button></li>)}</ul>}
    </section>
  );
}
