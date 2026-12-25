import { km } from "../geo";
import type { Entry, Festival, Pace, Place, TripDay, Vibe } from "../types";
import { addDays, hhmm, isOpen, nextOpening } from "./time";

export const DAY_START = 9 * 60, DAY_END = 21 * 60;
export const PER_DAY: Record<Pace, number> = { relaxed: 3, balanced: 4, intensive: 5 };
const BASE_COLORS = ["#E77D69", "#E7AD4D", "#5EAAA1", "#A69BCB", "#7FA8D1", "#829B72", "#D98B9B"];
export const dayColor = (i: number) => BASE_COLORS[i] ?? `hsl(${Math.round((i * 137.5) % 360)} 45% 68%)`;

type Pt = { lat: number; lng: number };
/** Rough door-to-door estimate from straight-line distance. Not a route: replace with a routing provider for real times. */
export function travelMins(a: Pt, b: Pt): number {
  const d = km(a, b) * 1.3; // streets are rarely straight
  return Math.ceil((d <= 1.5 ? (d / 4.5) * 60 : 10 + (d / 22) * 60) / 5) * 5;
}
const round5 = (m: number) => Math.ceil(m / 5) * 5;

/** Recomputes times in the given order. Locked and completed entries never move. */
export function reflow(entries: Entry[], date: string): Entry[] {
  let t = DAY_START;
  return entries.map((e, i) => {
    const travel = i ? travelMins(entries[i - 1].place, e.place) : 0;
    let start = e.start;
    if (e.lockedAt !== undefined) start = e.lockedAt;
    else if (!e.done) {
      start = round5(t + travel);
      const opens = nextOpening(e.place, date, start, e.dur);
      if (opens != null && opens - start <= 120) start = opens; // worth waiting for; longer gaps are flagged instead
    }
    t = Math.max(t, start + e.dur);
    return { ...e, travel, start };
  });
}

export interface Issue { entryId: string; kind: "closed" | "overlap" | "late" | "reported" | "access"; msg: string }
export function dayIssues(entries: Entry[], date: string, wheelchair = false): Issue[] {
  return entries.flatMap((e, i): Issue[] => {
    if (e.done) return [];
    const out: Issue[] = [], add = (kind: Issue["kind"], msg: string) => out.push({ entryId: e.id, kind, msg });
    if (e.place.closed) add("reported", "Google lists this place as closed.");
    else if (e.reportedClosed) add("reported", "You marked this place as closed.");
    else if (isOpen(e.place, date, e.start, e.start + e.dur) === false) add("closed", `Not open for the whole visit (${hhmm(e.start)}–${hhmm(e.start + e.dur)}).`);
    const prev = entries[i - 1];
    if (prev && prev.start + prev.dur + e.travel > e.start) add("overlap", `Not enough time to get here from ${prev.place.name}.`);
    if (e.start + e.dur > DAY_END) add("late", `Runs past ${hhmm(DAY_END)}.`);
    if (wheelchair && e.place.wheelchair !== true) add("access", e.place.wheelchair === false ? "Entrance is not wheelchair accessible." : "Wheelchair access is not confirmed.");
    return out;
  });
}

/** Rating pulled toward 4.0 when there are few reviews, on 0–1. */
export const quality = (p: Place) => Math.min(1, Math.max(0, ((p.rating * p.reviews + 4 * 200) / (p.reviews + 200) - 3) / 2));

export const newEntry = (place: Place): Entry => ({ id: crypto.randomUUID(), place, start: DAY_START, dur: place.visitMins, travel: 0 });

const centroid = (ps: Pt[]): Pt => ({ lat: ps.reduce((s, p) => s + p.lat, 0) / ps.length, lng: ps.reduce((s, p) => s + p.lng, 0) / ps.length });
const openAtAll = (p: Place, date: string) => nextOpening(p, date, DAY_START, p.visitMins) !== null;

function groupCost(ps: Place[], date: string) {
  if (!ps.length) return 0;
  const c = centroid(ps);
  return ps.reduce((s, p) => s + km(c, p) + (openAtAll(p, date) ? 0 : 100), 0);
}

/** Splits places into equal-sized, compact days, steering places away from days they are shut. */
function group(places: Place[], dates: string[], per: number): Place[][] {
  const rest = [...places], path = rest.splice(0, 1);
  while (rest.length) {
    const last = path[path.length - 1];
    let b = 0;
    rest.forEach((p, i) => { if (km(last, p) < km(last, rest[b])) b = i; });
    path.push(rest.splice(b, 1)[0]);
  }
  const size = Math.min(per, Math.max(1, Math.ceil(path.length / dates.length)));
  const days = dates.map((_, i) => path.slice(i * size, (i + 1) * size));
  for (let pass = 0, improved = true; improved && pass < 20; pass++) {
    improved = false;
    for (let a = 0; a < days.length; a++) for (let b = a + 1; b < days.length; b++)
      for (let i = 0; i < days[a].length; i++) for (let j = 0; j < days[b].length; j++) {
        const before = groupCost(days[a], dates[a]) + groupCost(days[b], dates[b]);
        const swap = () => { [days[a][i], days[b][j]] = [days[b][j], days[a][i]]; };
        swap();
        if (groupCost(days[a], dates[a]) + groupCost(days[b], dates[b]) < before - 1e-6) improved = true; else swap();
      }
  }
  return days;
}

function* permutations<T>(a: T[]): Generator<T[]> {
  if (a.length < 2) { yield a; return; }
  for (let i = 0; i < a.length; i++) for (const r of permutations([...a.slice(0, i), ...a.slice(i + 1)])) yield [a[i], ...r];
}
const mealGap = (e: Entry) => Math.min(...[[690, 810], [1050, 1200]].map(([f, t]) => Math.max(0, f - e.start, e.start - t)));

/** Tries every order of a day (at most 5 stops, so 120) and keeps the most practical one. */
export function bestOrder(entries: Entry[], date: string): Entry[] {
  let best = entries, bestCost = Infinity;
  for (const perm of permutations(entries)) {
    const day = reflow(perm, date);
    const cost = day.reduce((s, e) => s + e.travel + (e.place.vibe === "food" ? mealGap(e) / 2 : 0), 0) + dayIssues(day, date).length * 500 + (day.at(-1)?.start ?? 0) / 10;
    if (cost < bestCost) { best = day; bestCost = cost; }
  }
  return best;
}

export interface BuildOptions { start: string; days: number; pace: Pace; vibes: Vibe[]; wheelchair: boolean; must?: Set<string>; festivals: Festival[] }
export function buildDays(places: Place[], o: BuildOptions): TripDay[] {
  const dates = Array.from({ length: o.days }, (_, i) => addDays(o.start, i));
  const must = o.must ?? new Set<string>();
  const rank = (p: Place) => quality(p) + (must.has(p.id) ? 10 : 0);
  const pool = places
    .filter(p => !p.closed && (!o.vibes.length || o.vibes.includes(p.vibe) || must.has(p.id)) && (!o.wheelchair || p.wheelchair === true) && dates.some(d => openAtAll(p, d)))
    .sort((a, b) => rank(b) - rank(a));
  const per = PER_DAY[o.pace];
  const sights = pool.filter(p => p.vibe !== "food"), food = pool.filter(p => p.vibe === "food");

  // One meal a day, the rest sights. Vibes take turns so one category cannot fill the trip.
  const want = o.days * (sights.length && food.length ? per - 1 : per);
  const source = sights.length ? sights : food;
  const queues = Object.values(Object.groupBy(source, p => p.vibe)) as Place[][];
  const chosen = source.filter(p => must.has(p.id)).slice(0, want);
  for (let k = 0; chosen.length < want && queues.some(q => q.length); k++) {
    const p = queues[k % queues.length].shift();
    if (p && !chosen.includes(p)) chosen.push(p);
  }
  const groups = group(chosen, dates, per);
  if (sights.length) groups.forEach((g, i) => {
    const c = g.length ? centroid(g) : null;
    const open = food.filter(p => openAtAll(p, dates[i]));
    if (!open.length) return;
    const pick = open.reduce((a, b) => { const f = (p: Place) => rank(p) - (c ? km(c, p) / 5 : 0); return f(b) > f(a) ? b : a; });
    food.splice(food.indexOf(pick), 1);
    g.push(pick);
  });
  return dates.map((date, i) => ({ date, entries: bestOrder(groups[i].map(newEntry), date), festivals: o.festivals.filter(f => festivalOn(f, date)) }));
}

export function festivalOn(f: Festival, iso: string) {
  if (!f.recurring) return iso >= f.from && iso <= f.to;
  const d = iso.slice(5);
  return f.from <= f.to ? d >= f.from && d <= f.to : d >= f.from || d <= f.to; // may span New Year
}
