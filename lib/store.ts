"use client";
import { useSyncExternalStore } from "react";
import type { Place, Trip } from "./types";
// Trips live in this browser only. Everything goes through this file, so a server-backed store can replace it.
export interface SavedPlace { place: Place; where: string }
interface State { trips: Trip[]; saved: SavedPlace[] }
const KEY = "wanderboard:v1", EMPTY: State = { trips: [], saved: [] };
let raw: string | null = null, state = EMPTY;
const listeners = new Set<() => void>();

function read(): State {
  let now: string | null = null;
  try { now = localStorage.getItem(KEY); } catch { return state; }
  if (now !== raw) {
    raw = now;
    try { state = now ? { ...EMPTY, ...JSON.parse(now) } : EMPTY; } catch { state = EMPTY; }
  }
  return state;
}
function write(next: State): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; } // full or blocked
  listeners.forEach(l => l());
  return true;
}
function subscribe(l: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) l(); };
  listeners.add(l); window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
}
/** null until the browser store has been read (server render and first paint). */
export const useStore = () => useSyncExternalStore<State | null>(subscribe, read, () => null);

export const addTrip = (t: Trip) => { const s = read(); return write({ ...s, trips: [t, ...s.trips] }); };
export const deleteTrip = (id: string) => { const s = read(); return write({ ...s, trips: s.trips.filter(t => t.id !== id) }); };
/** Optimistic concurrency: refuses if the stored trip is not the revision this edit started from. */
export function saveTrip(t: Trip): "saved" | "conflict" | "failed" {
  const s = read(), live = s.trips.find(x => x.id === t.id);
  if (!live || live.rev !== t.rev) return "conflict";
  const next = { ...t, rev: t.rev + 1, updatedAt: new Date().toISOString() };
  return write({ ...s, trips: s.trips.map(x => (x.id === t.id ? next : x)) }) ? "saved" : "failed";
}
export function toggleSaved(place: Place, where: string) {
  const s = read(), has = s.saved.some(x => x.place.id === place.id);
  return write({ ...s, saved: has ? s.saved.filter(x => x.place.id !== place.id) : [{ place, where }, ...s.saved] });
}
