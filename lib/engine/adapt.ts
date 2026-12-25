import { km } from "../geo";
import { styledCost, tripCost } from "../cost";
import type { Entry, Forecast, HourWeather, Place, Trip, TripDay } from "../types";
import { dayIssues, newEntry, quality, reflow, travelMins, type Issue } from "./schedule";
import { hhmm, isOpen } from "./time";

/** S(a) = wpP + wrR + wdD + wcC + wtT + wvV. Every component is 0–1 and the weights sum to 1. */
export const WEIGHTS = { preference: 0.25, rating: 0.2, distance: 0.25, cost: 0.1, time: 0.1, variety: 0.1 };
export const RAIN = { prob: 60, mm: 0.3 }, SEVERE = { gust: 75, code: 95 };

export type Trigger = "rain" | "severe" | "closure" | "hours";
export interface Affected { dayIndex: number; entry: Entry; trigger: Trigger; reason: string; isProtected: boolean }
export interface Option { place: Place; score: number; confidence: number; costDelta: number; travelDelta: number; why: string[] }
export interface Change extends Affected { id: string; options: Option[] }
export interface Proposal { baseRev: number; createdAt: string; sources: string[]; changes: Change[]; unresolved: (Affected & { note: string })[] }

const during = (hours: HourWeather[], e: Entry) => hours.filter(w => w.h * 60 < e.start + e.dur && (w.h + 1) * 60 > e.start);
const wet = (w: HourWeather) => w.prob >= RAIN.prob && w.mm >= RAIN.mm;
const severe = (w: HourWeather) => (w.code >= SEVERE.code && w.prob >= 40) || w.gust >= SEVERE.gust;

/** Finds activities that no longer work. Changes nothing. */
export function findAffected(trip: Trip, forecast: Forecast | null, today: string): Affected[] {
  return trip.days.flatMap((d, dayIndex) => {
    if (d.date < today) return [];
    const issues = dayIssues(d.entries, d.date);
    return d.entries.flatMap((entry): Affected[] => {
      if (entry.done) return [];
      const base = { dayIndex, entry, isProtected: entry.lockedAt !== undefined || !!entry.booking };
      const issue = issues.find(i => i.entryId === entry.id && (i.kind === "reported" || i.kind === "closed"));
      if (issue) return [{ ...base, trigger: issue.kind === "reported" ? "closure" : "hours", reason: issue.msg }];
      const hours = during(forecast?.days[d.date] ?? [], entry);
      const bad = hours.find(severe);
      if (bad && entry.place.exposure !== "indoor")
        return [{ ...base, trigger: "severe", reason: `${bad.gust >= SEVERE.gust ? `Gusts up to ${Math.round(bad.gust)} km/h` : "Thunderstorms"} forecast around ${hhmm(bad.h * 60)}.` }];
      const rain = hours.filter(wet);
      if (rain.length && entry.place.exposure === "outdoor")
        return [{ ...base, trigger: "rain", reason: `${Math.max(...rain.map(w => w.prob))}% chance of rain around ${hhmm(rain[0].h * 60)}, and this is outdoors.` }];
      return [];
    });
  });
}

const key = (i: Issue) => `${i.entryId}:${i.kind}`;
/** Problems in `after` that were not already in `before`. */
const newIssues = (before: Entry[], after: Entry[], date: string, wheelchair: boolean) => {
  const old = new Set(dayIssues(before, date, wheelchair).map(key));
  return dayIssues(after, date, wheelchair).filter(i => !old.has(key(i)));
};
const travelSum = (es: Entry[]) => es.reduce((s, e) => s + e.travel, 0);
/** Notes stay with the slot; the old place's flags do not. */
const swapIn = (e: Entry, place: Place): Entry => ({ ...newEntry(place), id: e.id, notes: e.notes });

function rate(trip: Trip, days: TripDay[], a: Affected, p: Place): Option | null {
  const day = days[a.dayIndex], i = day.entries.findIndex(e => e.id === a.entry.id);
  // Hard constraints: any failure rejects the candidate.
  if (p.closed || km(trip.location, p) > trip.radius * 1.1) return null;
  if (trip.wheelchair && p.wheelchair !== true) return null;
  if ((a.trigger === "rain" || a.trigger === "severe") && p.exposure !== "indoor") return null;
  const next = reflow(day.entries.map((e, j) => (j === i ? swapIn(e, p) : e)), day.date), slot = next[i];
  if (isOpen(p, day.date, slot.start, slot.start + slot.dur) !== true) return null; // unpublished hours are not good enough
  if (newIssues(day.entries, next, day.date, trip.wheelchair).length) return null;
  const costDelta = styledCost(p, trip.style) - styledCost(a.entry.place, trip.style);
  if (trip.budget !== undefined && costDelta > 0 && tripCost(days, trip.style) + costDelta > trip.budget) return null;

  // Soft constraints.
  const others = day.entries.filter((_, j) => j !== i), near = travelMins(a.entry.place, p);
  const parts = {
    preference: (trip.vibes.length ? trip.vibes.includes(p.vibe) : p.vibe === a.entry.place.vibe) ? 1 : 0.4,
    rating: quality(p),
    distance: 1 - Math.min(1, near / 60),
    cost: p.priceLevel === undefined ? 0.5 : 1 - p.priceLevel / 4,
    time: 1 - Math.min(1, Math.abs(slot.start - a.entry.start) / 120),
    variety: others.some(e => e.place.vibe === p.vibe) ? 0.3 : 1,
  };
  const confidence = (1 + (p.priceLevel !== undefined ? 1 : 0) + Math.min(1, p.reviews / 500)) / 3; // hours are always known here
  const raw = (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).reduce((s, k) => s + WEIGHTS[k] * parts[k], 0);
  return {
    place: p, confidence, score: raw * (0.7 + 0.3 * confidence), costDelta, travelDelta: travelSum(next) - travelSum(day.entries),
    why: [
      ...(a.trigger === "rain" || a.trigger === "severe" ? ["Indoors"] : []),
      `${a.trigger === "rain" || a.trigger === "severe" ? "open" : "Open"} for your whole visit (${hhmm(slot.start)}–${hhmm(slot.start + slot.dur)})`,
      `about ${near} min from the original stop`,
      `rated ${p.rating.toFixed(1)} from ${p.reviews.toLocaleString("en-AU")} Google reviews`,
    ],
  };
}

const replace = (days: TripDay[], c: Affected, p: Place) => days.map((d, i) => (i !== c.dayIndex ? d
  : { ...d, entries: reflow(d.entries.map(e => (e.id === c.entry.id ? swapIn(e, p) : e)), d.date) }));

/** Builds a proposal for the traveller to review. Never mutates the trip. */
export function propose(trip: Trip, affected: Affected[], candidates: Place[], sources: string[]): Proposal {
  let days = trip.days;
  const used = new Set(trip.days.flatMap(d => d.entries.map(e => e.place.id)));
  const out: Proposal = { baseRev: trip.rev, createdAt: new Date().toISOString(), sources, changes: [], unresolved: [] };
  for (const a of affected) {
    if (a.isProtected) { out.unresolved.push({ ...a, note: "It's locked or booked, so it stays. Unlock it to see alternatives." }); continue; }
    const wantFood = a.entry.place.vibe === "food"; // a meal is only swapped for a meal, a sight for a sight
    const options = candidates.filter(p => !used.has(p.id) && (p.vibe === "food") === wantFood)
      .flatMap(p => rate(trip, days, a, p) ?? []).sort((x, y) => y.score - x.score).slice(0, 3);
    if (!options.length) { out.unresolved.push({ ...a, note: "No alternative nearby passes every check." }); continue; }
    options.forEach(o => used.add(o.place.id));
    days = replace(days, a, options[0].place); // later changes are judged against earlier ones
    out.changes.push({ ...a, id: a.entry.id, options });
  }
  return out;
}

export type ApplyResult = { ok: true; trip: Trip } | { ok: false; error: string };
/** Applies approved changes only. `picks` maps change id to the chosen place id. */
export function applyProposal(trip: Trip, proposal: Proposal, picks: Record<string, string>): ApplyResult {
  if (trip.rev !== proposal.baseRev) return { ok: false, error: "The trip changed after these suggestions were made. Check again for fresh ones." };
  let days = trip.days, n = 0;
  for (const c of proposal.changes) {
    if (!(c.id in picks)) continue;
    const o = c.options.find(x => x.place.id === picks[c.id]);
    const live = trip.days[c.dayIndex]?.entries.find(e => e.id === c.entry.id);
    if (!o || !live || live.lockedAt !== undefined || live.booking || live.done) return { ok: false, error: "One of these activities can no longer be changed." };
    days = replace(days, c, o.place); n++;
  }
  if (!n) return { ok: false, error: "Choose at least one change to accept." };
  for (let i = 0; i < days.length; i++) {
    const bad = newIssues(trip.days[i].entries, days[i].entries, days[i].date, trip.wheelchair)[0];
    if (bad) return { ok: false, error: `That combination creates a clash on day ${i + 1}: ${days[i].entries.find(e => e.id === bad.entryId)?.place.name}. ${bad.msg}` };
  }
  if (trip.budget !== undefined && tripCost(days, trip.style) > Math.max(trip.budget, tripCost(trip.days, trip.style))) return { ok: false, error: "That combination goes over your budget." };
  return { ok: true, trip: withVersion(trip, days, `Before ${n} accepted ${n === 1 ? "change" : "changes"}`) };
}

const withVersion = (trip: Trip, days: TripDay[], label: string): Trip =>
  ({ ...trip, days, history: [...trip.history, { rev: trip.rev, at: new Date().toISOString(), label, days: trip.days }] });

export function restoreVersion(trip: Trip, index: number): Trip {
  const v = trip.history[index];
  return v ? withVersion(trip, v.days, "Before restoring an earlier plan") : trip;
}
