"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import ComparePanel from "@/components/ComparePanel";
import Postcard from "@/components/Postcard";
import { getJSON } from "@/lib/client";
import { STYLE, styledCost, type Style } from "@/lib/cost";
import { buildDays, quality } from "@/lib/engine/schedule";
import { addDays, localToday } from "@/lib/engine/time";
import { km } from "@/lib/geo";
import { parseQuery } from "@/lib/parseQuery";
import { addTrip, useStore } from "@/lib/store";
import type { Festival, Location, Pace, Place, Vibe } from "@/lib/types";

const VIBES: Vibe[] = ["food", "nature", "culture", "city"];
const EXAMPLES = ["Weekend in Sydney", "Three days exploring Melbourne", "Culture in Kathmandu", "Nature and food in Hobart"];
const PAGE = 24; // each photo is a billed request, so cards load in pages
const SORTS = {
  high: { label: "Highest rated", by: () => (a: Place, b: Place) => b.rating - a.rating || b.reviews - a.reviews },
  low: { label: "Lowest rated", by: () => (a: Place, b: Place) => a.rating - b.rating },
  reviews: { label: "Most reviewed", by: () => (a: Place, b: Place) => b.reviews - a.reviews },
  relevance: { label: "Rating and reviews combined", by: () => (a: Place, b: Place) => quality(b) - quality(a) },
  distance: { label: "Nearest to centre", by: (c: Location) => (a: Place, b: Place) => km(c, a) - km(c, b) },
  cost: { label: "Lowest cost", by: () => (a: Place, b: Place) => styledCost(a, "comfort") - styledCost(b, "comfort") },
};
type Sort = keyof typeof SORTS;

export default function Discover() {
  const router = useRouter(), store = useStore();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Location[]>([]);
  const [loc, setLoc] = useState<Location | null>(null);
  const [radius, setRadius] = useState(15);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const [wheelchair, setWheelchair] = useState(false);
  const [maxPrice, setMaxPrice] = useState(4);
  const [sort, setSort] = useState<Sort>("high");
  const [shown, setShown] = useState(PAGE);
  const [cmp, setCmp] = useState<string[]>([]);
  const [start, setStart] = useState("");
  const [days, setDays] = useState(3);
  const [pace, setPace] = useState<Pace>("balanced");
  const [tier, setTier] = useState<Style>("comfort");
  const [budget, setBudget] = useState("");
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState("");
  const parsed = useMemo(() => parseQuery(query), [query]);

  useEffect(() => setStart(s => s || addDays(localToday(), 1)), []); // set after mount so server and browser clocks can't disagree

  useEffect(() => {
    if (loc || parsed.place.length < 2) { setSuggestions([]); return; }
    const ac = new AbortController();
    const t = setTimeout(() => getJSON<{ results: Location[] }>(`/api/geocode?q=${encodeURIComponent(parsed.place)}`, ac.signal)
      .then(j => { setSuggestions(j.results); setError(j.results.length ? "" : `No place called "${parsed.place}" found. Try just the city name.`); })
      .catch(e => e.name !== "AbortError" && setError(e.message)), 300);
    return () => { clearTimeout(t); ac.abort(); };
  }, [parsed.place, loc]);

  useEffect(() => {
    if (!loc) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      setLoading(true); setError("");
      getJSON<{ places: Place[] }>(`/api/places?lat=${loc.lat}&lng=${loc.lng}&radius=${radius}`, ac.signal)
        .then(j => { setPlaces(j.places); setCmp([]); setShown(PAGE); })
        .catch(e => { if (e.name !== "AbortError") { setError(e.message); setPlaces([]); } })
        .finally(() => !ac.signal.aborted && setLoading(false));
    }, 400);
    return () => { clearTimeout(t); ac.abort(); };
  }, [loc, radius]);

  function choose(l: Location) {
    setLoc(l); setSuggestions([]); setPlaces([]);
    setVibes(parsed.vibes);
    if (parsed.days) setDays(parsed.days);
    if (parsed.style) setTier(parsed.style);
    setQuery(l.label);
  }
  const results = useMemo(() => loc ? places
    .filter(p => (!vibes.length || vibes.includes(p.vibe)) && (!wheelchair || p.wheelchair === true) && (maxPrice === 4 || (p.priceLevel ?? 0) <= maxPrice))
    .sort(SORTS[sort].by(loc)) : [], [places, vibes, wheelchair, maxPrice, sort, loc]);
  const picked = cmp.flatMap(id => places.find(p => p.id === id) ?? []);
  const add = (id: string) => setCmp(c => (c.includes(id) || c.length >= 3 || !places.some(p => p.id === id) ? c : [...c, id]));
  const drop = (id: string) => setCmp(c => c.filter(x => x !== id));
  const move = (id: string, by: number) => setCmp(c => { const n = [...c], i = n.indexOf(id), j = i + by; if (j < 0 || j >= n.length) return c; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const savedIds = new Set(store?.saved.map(s => s.place.id));

  async function build() {
    if (!loc || !start) return;
    setBuilding(true); setBuildError("");
    let festivals: Festival[] = [];
    try {
      festivals = (await getJSON<{ events: Festival[] }>(`/api/events?lat=${loc.lat}&lng=${loc.lng}&country=${encodeURIComponent(loc.country)}&start=${start}&end=${addDays(start, days - 1)}`)).events;
    } catch { /* the plan is still useful without festivals */ }
    const planned = buildDays(places, { start, days, pace, vibes, wheelchair, must: savedIds, festivals });
    setBuilding(false);
    if (!planned.some(d => d.entries.length)) return setBuildError("None of these places fit your filters. Clear a vibe or the wheelchair filter and try again.");
    const id = crypto.randomUUID();
    const ok = addTrip({ id, name: `${days} ${days === 1 ? "day" : "days"} in ${loc.label.split(",")[0]}`, location: loc, radius, style: tier, pace, vibes, wheelchair, budget: +budget > 0 ? +budget : undefined, days: planned, rev: 1, updatedAt: new Date().toISOString(), history: [] });
    if (ok) router.push(`/trips/${id}`); else setBuildError("Your browser would not store the trip. Free up site storage or leave private browsing, then try again.");
  }

  return (
    <>
      <section className="hero">
        <h1>Where to next?</h1>
        <div className="search">
          <input value={query} onChange={e => { setQuery(e.target.value); setLoc(null); }} placeholder="Three days exploring Melbourne" aria-label="Search for a destination" autoComplete="off" />
          {suggestions.length > 0 && <ul className="suggest" aria-label="Matching destinations">{suggestions.map(s => <li key={s.id}><button onClick={() => choose(s)}>{s.label}</button></li>)}</ul>}
        </div>
        {!loc && <div className="chips">{EXAMPLES.map(c => <button key={c} onClick={() => setQuery(c)}>{c}</button>)}</div>}
      </section>
      {error && <p className="banner" role="alert">{error}</p>}

      {loc && <>
        <section className="filters" aria-label="Filters">
          <div className="chips" role="group" aria-label="Vibe">{VIBES.map(v => <button key={v} aria-pressed={vibes.includes(v)} onClick={() => setVibes(vibes.includes(v) ? vibes.filter(x => x !== v) : [...vibes, v])}>{v}</button>)}
            <button aria-pressed={wheelchair} onClick={() => setWheelchair(!wheelchair)}>Wheelchair entrance</button></div>
          <label>Price<select value={maxPrice} onChange={e => setMaxPrice(+e.target.value)}><option value={4}>Any</option><option value={1}>Low</option><option value={2}>Up to moderate</option></select></label>
          <label>Sort by<select value={sort} onChange={e => setSort(e.target.value as Sort)}>{(Object.keys(SORTS) as Sort[]).map(s => <option key={s} value={s}>{SORTS[s].label}</option>)}</select></label>
          <label>Within {radius} km<input type="range" min={5} max={50} step={5} value={radius} onChange={e => setRadius(+e.target.value)} /></label>
        </section>
        {loading ? <div className="grid" aria-busy="true" aria-label="Loading places">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton" />)}</div>
          : <div className="grid">{results.slice(0, shown).map((p, i) => <Postcard key={p.id} p={p} i={i} where={loc.label} saved={savedIds.has(p.id)} on={cmp.includes(p.id)} full={cmp.length >= 3} onCompare={() => (cmp.includes(p.id) ? drop(p.id) : add(p.id))} tier={tier} />)}</div>}
        {!loading && !error && places.length > 0 && !results.length && <p>No matches. Clear a filter or widen the distance.</p>}
        {!loading && results.length > shown && <button className="more" onClick={() => setShown(shown + PAGE)}>Show more ({results.length - shown} left)</button>}

        {places.length > 0 && !loading && <section className="plan" aria-labelledby="plan-h">
          <h2 id="plan-h">Plan a trip to {loc.label.split(",")[0]}</h2>
          <div className="fields">
            <label>First day<input type="date" value={start} onChange={e => setStart(e.target.value)} /></label>
            <label>Days<select value={days} onChange={e => setDays(+e.target.value)}>{Array.from({ length: 14 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
            <label>Pace<select value={pace} onChange={e => setPace(e.target.value as Pace)}><option value="relaxed">Relaxed, 3 stops a day</option><option value="balanced">Balanced, 4 stops a day</option><option value="intensive">Full, 5 stops a day</option></select></label>
            <label>Style<select value={tier} onChange={e => setTier(e.target.value as Style)}>{(Object.keys(STYLE) as Style[]).map(s => <option key={s} value={s}>{STYLE[s].label}</option>)}</select></label>
            <label>Budget per person, US$ (optional)<input type="number" min={0} inputMode="numeric" value={budget} onChange={e => setBudget(e.target.value)} /></label>
            <button className="go" onClick={build} disabled={!start || building}>{building ? "Building…" : "Build itinerary"}</button>
          </div>
          <p className="muted">Uses the vibe and wheelchair filters above, and puts saved places first.</p>
          {buildError && <p className="banner" role="alert">{buildError}</p>}
        </section>}
        {places.length > 0 && <ComparePanel items={picked} center={loc} tier={tier} onAdd={add} onMove={move} onRemove={drop} onClear={() => setCmp([])} />}
        <p className="muted">Places, ratings and photos from Google. Costs and visit times are our estimates.</p>
      </>}
    </>
  );
}
