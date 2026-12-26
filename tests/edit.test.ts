import { describe, expect, it } from "vitest";
import { moveEntry } from "@/lib/engine/edit";
import { newEntry } from "@/lib/engine/schedule";
import { moveItem } from "@/lib/list";
import type { Place, TripDay } from "@/lib/types";

const place = (id: string): Place => ({
  id,
  name: id,
  vibe: "culture",
  rating: 4.5,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "",
  lat: 0,
  lng: 0,
  exposure: "indoor",
  visitMins: 60,
  fetchedAt: "",
});
const day = (date: string, ids: string[]): TripDay => ({
  date,
  festivals: [],
  entries: ids.map((id) => ({ ...newEntry(place(id)), id })),
});
const idsByDay = (days: TripDay[]) =>
  days.map(({ entries }) => entries.map((entry) => entry.id));

describe("moveItem", () => {
  it("moves an item by an offset without changing the original", () => {
    const list = ["a", "b", "c"];
    expect(moveItem(list, 0, 1)).toEqual(["b", "a", "c"]);
    expect(list).toEqual(["a", "b", "c"]);
  });
  it("keeps the list when the move would leave either end, or the item is missing", () => {
    const list = ["a", "b"];
    expect(moveItem(list, 0, -1)).toBe(list);
    expect(moveItem(list, 1, 1)).toBe(list);
    expect(moveItem(list, -1, 1)).toBe(list);
  });
});

describe("moveEntry", () => {
  const days = [day("2027-03-01", ["a", "b"]), day("2027-03-02", ["c"])];
  it("adds to the end of another day", () => {
    expect(idsByDay(moveEntry(days, "a", 1))).toEqual([["b"], ["c", "a"]]);
  });
  it("inserts in front of the entry it was dropped on", () => {
    expect(idsByDay(moveEntry(days, "a", 1, "c"))).toEqual([["b"], ["a", "c"]]);
    expect(idsByDay(moveEntry(days, "b", 0, "a"))).toEqual([["b", "a"], ["c"]]);
  });
  it("changes nothing for an unknown entry or a drop on itself", () => {
    expect(moveEntry(days, "nope", 1)).toBe(days);
    expect(moveEntry(days, "a", 0, "a")).toBe(days);
  });
});
