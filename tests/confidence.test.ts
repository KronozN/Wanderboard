import { describe, expect, it } from "vitest";
import { pricedStops } from "@/lib/cost";
import {
  confidenceOf,
  forecastConfidence,
  isOutOfDate,
  placeScore,
} from "@/lib/engine/confidence";
import { newEntry } from "@/lib/engine/schedule";
import type { Forecast, Place, TripDay } from "@/lib/types";

const NOW = Date.parse("2027-03-01T12:00:00Z");
const hoursAgo = (hours: number) =>
  new Date(NOW - hours * 60 * 60 * 1000).toISOString();
const place = (extra: Partial<Place> = {}): Place => ({
  id: "a",
  name: "a",
  vibe: "culture",
  rating: 4.5,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "",
  lat: 0,
  lng: 0,
  priceLevel: 1,
  hours: [[0, 600]],
  exposure: "indoor",
  visitMins: 60,
  fetchedAt: hoursAgo(1),
  ...extra,
});
const daysWith = (...places: Place[]): TripDay[] => [
  { date: "2027-03-01", festivals: [], entries: places.map(newEntry) },
];
const forecast = (fetchedAt: string): Forecast => ({
  days: {},
  source: "test",
  fetchedAt,
});

describe("confidence in a place", () => {
  it.each([
    ["everything is published", {}, "high"],
    ["one thing is missing", { hours: undefined }, "medium"],
    ["it is free", { priceLevel: 0 }, "high"],
    [
      "two things are missing",
      { hours: undefined, priceLevel: undefined },
      "low",
    ],
    [
      "there are few reviews too",
      { priceLevel: undefined, reviews: 50 },
      "low",
    ],
  ] as const)("when %s", (_when, extra, expected) =>
    expect(confidenceOf(placeScore(place(extra)))).toBe(expected),
  );
});

it.each([
  ["2027-03-01", "high"],
  ["2027-03-04", "high"],
  ["2027-03-05", "medium"],
  ["2027-03-08", "medium"],
  ["2027-03-09", "low"],
])("trusts a forecast for %s from 1 March: %s", (date, expected) =>
  expect(forecastConfidence(date, "2027-03-01")).toBe(expected),
);

describe("out of date", () => {
  it("allows a forecast 6 hours and place details a day", () => {
    const check = (placeAge: number, forecastAge: number) =>
      isOutOfDate(
        daysWith(place(), place({ fetchedAt: hoursAgo(placeAge) })),
        forecast(hoursAgo(forecastAge)),
        NOW,
      );
    expect(check(23, 5)).toBe(false);
    expect(check(23, 7)).toBe(true);
    expect(check(25, 5)).toBe(true);
  });
  it("doesn't mind a forecast that couldn't be loaded", () =>
    expect(isOutOfDate(daysWith(place()), null, NOW)).toBe(false));
});

it("counts free places as priced", () =>
  expect(
    pricedStops(
      daysWith(place({ priceLevel: 0 }), place({ priceLevel: undefined })),
    ),
  ).toEqual({ priced: 1, total: 2 }));
