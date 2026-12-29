import { ConflictError, type Backend, type Library } from "./backend";
import {
  MAX_VERSIONS,
  RESTORE_LABEL,
  toStoredDay,
  type NewTrip,
  type PlaceFeedback,
  type SavedPlace,
  type StoredVersion,
  type TripListing,
} from "./storedTrip";
import type { Entry, Place } from "./types";

interface LocalTrip extends TripListing {
  /** Newest first. */
  versions: StoredVersion[];
}
interface State {
  trips: LocalTrip[];
  saved: SavedPlace[];
  feedback: PlaceFeedback[];
}
const EMPTY: State = { trips: [], saved: [], feedback: [] };

const STORAGE_KEY = "wanderboard:v2";
const OLD_STORAGE_KEY = "wanderboard:v1";
const NOT_STORED =
  "Your browser would not store this. Free up site storage or leave private browsing, then try again.";

/** Version 1 kept every place's details. Only the parts that are read here are described. */
interface OldDay {
  date: string;
  entries: Entry[];
}
interface OldState {
  trips?: (Omit<TripListing, "days"> & {
    days: OldDay[];
    history: { rev: number; at: string; label: string; days: OldDay[] }[];
  })[];
  saved?: { place: Place; where: string }[];
}

function upgrade({ trips = [], saved = [] }: OldState): State {
  return {
    trips: trips.map(({ history, days, ...trip }) => ({
      ...trip,
      // Trips saved before group size was asked for were planned for one person.
      travellers: trip.travellers ?? 1,
      days: days.map(toStoredDay),
      versions: history
        .map((version) => ({
          ...version,
          days: version.days.map(toStoredDay),
        }))
        .reverse()
        .slice(0, MAX_VERSIONS),
    })),
    saved: saved.map(({ place, where }) => ({
      placeId: place.id,
      vibe: place.vibe,
      where,
    })),
    feedback: [],
  };
}

function write(state: State): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    throw new Error(NOT_STORED);
  }
}

function upgradeStorage(): State {
  const old = localStorage.getItem(OLD_STORAGE_KEY);
  if (!old) return EMPTY;
  const state = upgrade(JSON.parse(old));
  try {
    write(state);
    localStorage.removeItem(OLD_STORAGE_KEY);
  } catch {
    // Storage is full. The old copy stays, and is upgraded again next time.
  }
  return state;
}

function read(): State {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    // Browsers used before feedback was asked for have none stored.
    return text ? { ...EMPTY, ...JSON.parse(text) } : upgradeStorage();
  } catch {
    return EMPTY; // blocked or unreadable
  }
}

/** Applies a change to one trip, if it is still at the revision the change started from. */
function changeTrip(
  id: string,
  rev: number,
  change: (trip: LocalTrip) => LocalTrip,
): number {
  const state = read();
  const current = state.trips.find((trip) => trip.id === id);
  if (current?.rev !== rev) throw new ConflictError();
  const next = {
    ...change(current),
    rev: rev + 1,
    updatedAt: new Date().toISOString(),
  };
  write({
    ...state,
    trips: state.trips.map((trip) => (trip.id === id ? next : trip)),
  });
  return next.rev;
}

function versionsWithCurrent(
  { rev, days, versions }: LocalTrip,
  label: string,
): StoredVersion[] {
  const current = { rev, label, at: new Date().toISOString(), days };
  return [current, ...versions].slice(0, MAX_VERSIONS);
}

const toListing = ({ versions, ...listing }: LocalTrip): TripListing => listing;

const feedbackExcept = ({ feedback }: State, id: string) =>
  feedback.filter(({ placeId }) => placeId !== id);

export const localBackend: Backend = {
  async load(): Promise<Library> {
    const { trips, saved, feedback } = read();
    return { trips: trips.map(toListing), saved, feedback };
  },
  async getTrip(id) {
    const trip = read().trips.find((trip) => trip.id === id);
    if (!trip) return null;
    const versions = trip.versions.map(({ days, ...summary }) => summary);
    return { ...trip, versions };
  },
  async createTrip({ id, rev, trip, versions }) {
    const state = read();
    if (state.trips.some((existing) => existing.id === id)) return;
    const updatedAt = new Date().toISOString();
    const added = { ...trip, id, rev, updatedAt, versions };
    write({ ...state, trips: [added, ...state.trips] });
  },
  async updateTrip(id, { rev, trip, versionLabel }) {
    return changeTrip(id, rev, (current) => ({
      ...trip,
      id,
      rev,
      updatedAt: current.updatedAt,
      versions: versionLabel
        ? versionsWithCurrent(current, versionLabel)
        : current.versions,
    }));
  },
  async restoreTrip(id, { rev, versionRev }) {
    changeTrip(id, rev, (current) => {
      const version = current.versions.find(({ rev }) => rev === versionRev);
      if (!version) throw new Error("That version is gone.");
      const versions = versionsWithCurrent(current, RESTORE_LABEL);
      return { ...current, days: version.days, versions };
    });
  },
  async deleteTrip(id) {
    const state = read();
    write({ ...state, trips: state.trips.filter((trip) => trip.id !== id) });
  },
  async savePlace(place) {
    const state = read();
    const others = state.saved.filter(
      ({ placeId }) => placeId !== place.placeId,
    );
    write({ ...state, saved: [place, ...others] });
  },
  async unsavePlace(placeId) {
    const state = read();
    const saved = state.saved.filter((place) => place.placeId !== placeId);
    write({ ...state, saved });
  },
  async giveFeedback(answer) {
    const state = read();
    write({
      ...state,
      feedback: [answer, ...feedbackExcept(state, answer.placeId)],
    });
  },
  async removeFeedback(placeId) {
    const state = read();
    write({ ...state, feedback: feedbackExcept(state, placeId) });
  },
  async clearFeedback() {
    write({ ...read(), feedback: [] });
  },
};

export const hasLocalTrip = (id: string) =>
  read().trips.some((trip) => trip.id === id);

/** Everything needed to copy this browser's trips somewhere else. */
export const localTripsToMove = (): NewTrip[] =>
  read().trips.map(({ id, rev, updatedAt, versions, ...trip }) => ({
    id,
    rev,
    trip,
    versions,
  }));

/** Calls back when another tab changes this browser's trips. */
export function onLocalChange(callback: () => void): () => void {
  const listener = ({ key }: StorageEvent) => {
    if (key === STORAGE_KEY || key === null) callback();
  };
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}
