"use client";
import { useSyncExternalStore } from "react";
import type { Place, Trip } from "./types";

// Trips live in this browser only. Everything goes through this file, so a server-backed store can replace it.
export interface SavedPlace {
  place: Place;
  where: string;
}
interface State {
  trips: Trip[];
  saved: SavedPlace[];
}
export type SaveResult = "saved" | "conflict" | "failed";

const STORAGE_KEY = "wanderboard:v1";
const EMPTY: State = { trips: [], saved: [] };

// useSyncExternalStore needs a stable snapshot, so parse again only when the stored text changes.
let cachedText: string | null = null;
let cachedState = EMPTY;
const listeners = new Set<() => void>();

/** Trips saved before group size was asked for were planned for one person. */
const withTravellers = (trip: Trip): Trip => ({
  ...trip,
  travellers: trip.travellers ?? 1,
});

function parseState(text: string | null): State {
  if (!text) return EMPTY;
  try {
    const state: State = { ...EMPTY, ...JSON.parse(text) };
    return { ...state, trips: state.trips.map(withTravellers) };
  } catch {
    return EMPTY;
  }
}

function read(): State {
  let text: string | null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedState; // storage is blocked
  }
  if (text !== cachedText) {
    cachedText = text;
    cachedState = parseState(text);
  }
  return cachedState;
}

/** Returns false when browser storage is full or blocked. */
function write(next: State): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** null until the browser store has been read (server render and first paint). */
export const useStore = () =>
  useSyncExternalStore<State | null>(subscribe, read, () => null);

export function addTrip(trip: Trip): boolean {
  const state = read();
  return write({ ...state, trips: [trip, ...state.trips] });
}

export function deleteTrip(id: string): boolean {
  const state = read();
  return write({
    ...state,
    trips: state.trips.filter((trip) => trip.id !== id),
  });
}

/** Optimistic concurrency: refuses if the stored trip is not the revision this edit started from. */
export function saveTrip(edited: Trip): SaveResult {
  const state = read();
  const stored = state.trips.find((trip) => trip.id === edited.id);
  if (!stored || stored.rev !== edited.rev) return "conflict";

  const next = {
    ...edited,
    rev: edited.rev + 1,
    updatedAt: new Date().toISOString(),
  };
  const trips = state.trips.map((trip) => (trip.id === next.id ? next : trip));
  return write({ ...state, trips }) ? "saved" : "failed";
}

export function toggleSaved(place: Place, where: string): boolean {
  const state = read();
  const others = state.saved.filter((item) => item.place.id !== place.id);
  const wasSaved = others.length < state.saved.length;
  return write({
    ...state,
    saved: wasSaved ? others : [{ place, where }, ...state.saved],
  });
}
