import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError } from "@/lib/backend";
import { newEntry } from "@/lib/engine/schedule";
import {
  hasLocalTrip,
  localBackend,
  localTripsToMove,
} from "@/lib/localBackend";
import { newTripSchema } from "@/lib/server/tripSchema";
import type { Place } from "@/lib/types";

const OLD_KEY = "wanderboard:v1";
const NEW_KEY = "wanderboard:v2";
const PLACE: Place = {
  id: "ChIJ_place-1",
  name: "Secret Garden",
  vibe: "nature",
  rating: 4.5,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "",
  lat: -33.87,
  lng: 151.2,
  exposure: "outdoor",
  visitMins: 60,
  fetchedAt: "2027-01-01T00:00:00Z",
};
const day = (entries = [newEntry(PLACE)]) => ({
  date: "2027-03-01",
  festivals: [{ name: "Fair" }],
  entries,
});
const ID = "3d7b1c0d-520c-4cf3-8877-1d9cd38a5db3";
const OLD_STATE = {
  trips: [
    {
      id: ID,
      name: "1 day in Sydney",
      location: {
        id: "R1",
        label: "Sydney",
        lat: -33.87,
        lng: 151.2,
        country: "Australia",
      },
      radius: 15,
      style: "comfort",
      pace: "balanced",
      vibes: [],
      wheelchair: false,
      rev: 3,
      updatedAt: "2027-01-02T00:00:00.000Z",
      days: [day()],
      history: [
        {
          rev: 1,
          at: "2027-01-01T00:00:00.000Z",
          label: "First",
          days: [day([])],
        },
        {
          rev: 2,
          at: "2027-01-02T00:00:00.000Z",
          label: "Second",
          days: [day()],
        },
      ],
    },
  ],
  saved: [{ place: PLACE, where: "Sydney" }],
};

let storage: Map<string, string>;
let isFull: boolean;
beforeEach(() => {
  storage = new Map([[OLD_KEY, JSON.stringify(OLD_STATE)]]);
  isFull = false;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (isFull) throw new Error("QuotaExceededError");
      storage.set(key, value);
    },
    removeItem: (key: string) => storage.delete(key),
  });
});
const edit = async () => {
  const [{ rev, trip }] = localTripsToMove();
  return { rev, trip };
};

describe("upgrading trips saved by earlier releases", () => {
  it("keeps trips, versions and saved places, without Google's details", async () => {
    const { trips, saved } = await localBackend.load();
    expect(trips).toMatchObject([
      {
        id: ID,
        rev: 3,
        travellers: 1,
        days: [{ entries: [{ placeId: PLACE.id, vibe: "nature" }] }],
      },
    ]);
    expect(saved).toEqual([
      { placeId: PLACE.id, vibe: "nature", where: "Sydney" },
    ]);
    const { versions } = (await localBackend.getTrip(ID))!;
    expect(versions.map(({ label }) => label)).toEqual(["Second", "First"]);
    expect(storage.has(OLD_KEY)).toBe(false);
    expect(storage.get(NEW_KEY)).not.toContain(PLACE.name);
  });
  it("shows the old trips, and keeps the old copy, when storage is full", async () => {
    isFull = true;
    expect((await localBackend.load()).trips).toHaveLength(1);
    expect(storage.has(OLD_KEY)).toBe(true);
  });
  it("gives trips that the account accepts", () => {
    for (const trip of localTripsToMove())
      expect(newTripSchema.safeParse(trip).error).toBeUndefined();
  });
});

describe("trips in this browser", () => {
  it("refuses an edit made from an old revision", async () => {
    const { rev, trip } = await edit();
    expect(await localBackend.updateTrip(ID, { rev, trip })).toBe(rev + 1);
    await expect(localBackend.updateTrip(ID, { rev, trip })).rejects.toThrow(
      ConflictError,
    );
  });
  it("restores a version, and keeps the days it replaced", async () => {
    await localBackend.restoreTrip(ID, { rev: 3, versionRev: 1 });
    const trip = (await localBackend.getTrip(ID))!;
    expect(trip).toMatchObject({ rev: 4, days: [{ entries: [] }] });
    expect(trip.versions.map(({ rev }) => rev)).toEqual([3, 2, 1]);
  });
  it("says so when the browser won't store a change", async () => {
    const { rev, trip } = await edit();
    isFull = true;
    await expect(localBackend.updateTrip(ID, { rev, trip })).rejects.toThrow(
      "would not store",
    );
  });
  it("deletes trips and forgets saved places", async () => {
    await localBackend.deleteTrip(ID);
    await localBackend.unsavePlace(PLACE.id);
    expect(hasLocalTrip(ID)).toBe(false);
    expect(await localBackend.load()).toEqual({
      trips: [],
      saved: [],
      feedback: [],
    });
  });
  it("keeps one answer for each place, and forgets them", async () => {
    const feedback = async () => (await localBackend.load()).feedback;
    const answer = { placeId: PLACE.id, vibe: PLACE.vibe, liked: true };
    await localBackend.giveFeedback(answer);
    await localBackend.giveFeedback({ ...answer, liked: false });
    expect(await feedback()).toEqual([{ ...answer, liked: false }]);
    await localBackend.removeFeedback(PLACE.id);
    expect(await feedback()).toEqual([]);
    await localBackend.giveFeedback(answer);
    await localBackend.clearFeedback();
    expect(await feedback()).toEqual([]);
  });
  it("opens storage from before feedback was asked for", async () => {
    storage.set(NEW_KEY, JSON.stringify({ trips: [], saved: [] }));
    expect((await localBackend.load()).feedback).toEqual([]);
  });
});
