import { describe, expect, it } from "vitest";
import {
  countUnpriced,
  DEFAULT_FILTERS,
  filterPlaces,
} from "@/lib/placeFilters";
import type { Place, PriceLevel } from "@/lib/types";

const CENTRE = { lat: 0, lng: 0 };
const place = (id: string, priceLevel?: PriceLevel): Place => ({
  id,
  name: id,
  vibe: "food",
  rating: 4,
  reviews: 100,
  ratingSource: "stars",
  blurb: "",
  ...CENTRE,
  priceLevel,
  exposure: "indoor",
  visitMins: 60,
  fetchedAt: "2027-01-01T00:00:00Z",
});
const PLACES = [place("cheap", 1), place("dear", 3), place("unpriced")];
const idsFor = (filters = {}) =>
  filterPlaces(PLACES, { ...DEFAULT_FILTERS, ...filters }, CENTRE).map(
    ({ id }) => id,
  );

describe("price filter", () => {
  it("shows everything when any price will do", () => {
    expect(idsFor()).toHaveLength(3);
    expect(countUnpriced(PLACES, DEFAULT_FILTERS, CENTRE)).toBe(0);
  });
  it("does not treat an unpublished price as cheap", () => {
    expect(idsFor({ maxPrice: 1 })).toEqual(["cheap"]);
  });
  it("includes unpublished prices on request, and counts them either way", () => {
    expect(idsFor({ maxPrice: 1, includeUnpriced: true })).toEqual([
      "cheap",
      "unpriced",
    ]);
    for (const includeUnpriced of [true, false])
      expect(
        countUnpriced(
          PLACES,
          { ...DEFAULT_FILTERS, maxPrice: 1, includeUnpriced },
          CENTRE,
        ),
      ).toBe(1);
  });
  it("counts only places the other filters allow", () => {
    const filters = { ...DEFAULT_FILTERS, maxPrice: 1, wheelchair: true };
    expect(countUnpriced(PLACES, filters, CENTRE)).toBe(0);
  });
});
