import { describe, expect, it } from "vitest";
import { buildDays } from "@/lib/engine/build";
import { tasteFrom, tasteNotes } from "@/lib/engine/taste";
import type { PlaceFeedback } from "@/lib/storedTrip";
import type { Place, Vibe } from "@/lib/types";

const place = (id: string, vibe: Vibe, rating = 4.5): Place => ({
  id,
  name: id,
  vibe,
  rating,
  reviews: 5000,
  ratingSource: "stars",
  blurb: "",
  lat: -33.87,
  lng: 151.21,
  exposure: "indoor",
  visitMins: 60,
  fetchedAt: "2027-01-01T00:00:00Z",
});
const several = (vibe: Vibe) =>
  Array.from({ length: 12 }, (_, i) => place(`${vibe}${i}`, vibe));
const PLACES = (["food", "nature", "culture", "city"] as const).flatMap(
  several,
);
const about = (placeId: string, vibe: Vibe, liked: boolean): PlaceFeedback => ({
  placeId,
  vibe,
  liked,
});
/** Answers about places in other cities. */
const elsewhere = (count: number, vibe: Vibe, liked: boolean) =>
  Array.from({ length: count }, (_, i) =>
    about(`other-${vibe}${i}`, vibe, liked),
  );

const plan = (
  feedback: PlaceFeedback[],
  { places = PLACES, mustSee = new Set<string>() } = {},
) =>
  buildDays(places, {
    start: "2027-03-01",
    days: 3,
    pace: "balanced",
    vibes: [],
    wheelchair: false,
    mustSee,
    taste: tasteFrom(feedback),
  }).flatMap(({ entries }) => entries.map((entry) => entry.place));
const count = (places: Place[], vibe: Vibe) =>
  places.filter((stop) => stop.vibe === vibe).length;

describe("planning from feedback", () => {
  it("never plans a place that wasn't for them, even a saved one", () => {
    const ids = plan([about("nature0", "nature", false)], {
      mustSee: new Set(["nature0"]),
    }).map(({ id }) => id);
    expect(ids).not.toContain("nature0");
    expect(ids).toHaveLength(12);
  });
  it("puts a liked place ahead of slightly better rated ones, not of far better ones", () => {
    const withLiked = (rating: number) =>
      plan([about("liked", "nature", true)], {
        places: [...PLACES, place("liked", "nature", rating)],
      }).map(({ id }) => id);
    expect(withLiked(4.3)).toContain("liked");
    expect(withLiked(3.5)).not.toContain("liked");
  });
  it("gives more stops to the kinds they like, and drops none", () => {
    const stops = plan([
      ...elsewhere(12, "nature", true),
      ...elsewhere(12, "city", false),
    ]);
    expect(count(stops, "nature")).toBeGreaterThan(count(stops, "culture"));
    expect(count(stops, "culture")).toBeGreaterThan(count(stops, "city"));
    expect(count(stops, "city")).toBeGreaterThan(0);
    expect(count(stops, "food")).toBe(3);
  });
  it("keeps an even mix after a single answer, or when answers cancel out", () => {
    for (const feedback of [
      elsewhere(1, "nature", true),
      [...elsewhere(3, "city", true), about("x", "city", false)],
      [about("a", "nature", true), about("b", "nature", false)],
    ]) {
      const stops = plan(feedback);
      for (const vibe of ["nature", "culture", "city"] as const)
        expect(count(stops, vibe)).toBe(3);
    }
  });
});

describe("explaining how feedback counted", () => {
  const feedback = [
    about("nature0", "nature", false),
    about("city1", "city", true),
    ...elsewhere(2, "culture", true),
  ];
  it("says what was left out, favoured and preferred", () => {
    expect(tasteNotes(feedback, PLACES, [])).toEqual([
      'Left out 1 place you marked "Not for me".',
      'Favoured 1 place you marked "Good for me".',
      "Leans towards culture and city, from your feedback.",
    ]);
  });
  it("leaves out what had no part in the plan", () => {
    expect(tasteNotes([], PLACES, [])).toEqual([]);
    expect(tasteNotes(feedback, PLACES, ["culture"])).toEqual([]);
    expect(tasteNotes(elsewhere(5, "food", true), PLACES, [])).toEqual([]);
  });
});
