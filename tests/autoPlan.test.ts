import { describe, expect, it } from "vitest";
import { autoPlan, type AutoPlanOptions } from "@/lib/autoPlan";
import { groupCost } from "@/lib/cost";
import { curated } from "@/lib/providers/curated";
import type { Place, PriceLevel, Vibe } from "@/lib/types";

const SYDNEY = { lat: -33.87, lng: 151.21 };
const place = (id: string, vibe: Vibe, priceLevel: PriceLevel): Place => ({
  id,
  name: id,
  vibe,
  rating: priceLevel ? 4.8 : 4.2,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "",
  ...SYDNEY,
  exposure: "indoor",
  visitMins: 60,
  priceLevel,
  fetchedAt: "2027-01-01T00:00:00Z",
});
const free = Array.from({ length: 12 }, (_, i) =>
  place(`free${i}`, "nature", 0),
);
const pricey = Array.from({ length: 12 }, (_, i) =>
  place(`pricey${i}`, "city", 4),
);
const plan = (
  options: Partial<AutoPlanOptions>,
  places = [...pricey, ...free],
) =>
  autoPlan({
    location: { id: "s", label: "Sydney", country: "Australia", ...SYDNEY },
    radius: 15,
    places,
    vibes: [],
    wheelchair: false,
    savedIds: new Set(),
    festivals: [],
    planNotes: [],
    plan: {
      start: "2027-03-01",
      days: 3,
      pace: "balanced",
      style: "auto",
      travellers: 1,
      budget: "",
      ...options,
    },
  });
const ready = (options: Partial<AutoPlanOptions>) => {
  const result = plan(options);
  if (result.kind !== "ready")
    throw new Error(`Expected a plan: ${result.kind}`);
  return result.trip;
};

describe("planning automatically", () => {
  it("uses comfort when no budget is given", () => {
    expect(ready({})).toMatchObject({ style: "comfort", budget: undefined });
  });
  it("spends a generous budget on comfort", () => {
    expect(ready({ budget: "9000" }).style).toBe("luxury");
  });
  it("shares the budget between everyone travelling", () => {
    const alone = ready({ budget: "3000" });
    const group = ready({ budget: "3000", travellers: 4 });
    expect(group.travellers).toBe(4);
    expect(groupCost(group)).toBeLessThanOrEqual(3000);
    expect(group.style).not.toBe(alone.style);
  });
  it("drops pricier places before giving up", () => {
    const trip = ready({ budget: "130" });
    expect(groupCost(trip)).toBeLessThanOrEqual(130);
    expect(trip.days.every((day) => day.entries.length > 0)).toBe(true);
  });
  it("keeps the style the traveller asked for", () => {
    expect(ready({ style: "comfort", budget: "9000" }).style).toBe("comfort");
  });
  it("offers a shorter trip and the cheapest one when the budget is too low", () => {
    const result = plan({ budget: "80" });
    if (result.kind !== "overBudget") throw new Error(result.kind);
    expect(result.shorter?.days).toHaveLength(2);
    expect(groupCost(result.shorter!)).toBeLessThanOrEqual(80);
    expect(result.cheapest.days).toHaveLength(3);
    expect(groupCost(result.cheapest)).toBeGreaterThan(80);
  });
  it("offers no shorter trip when even one day costs too much", () => {
    expect(plan({ budget: "10" })).toMatchObject({
      kind: "overBudget",
      shorter: null,
    });
  });
  it("says so when no place fits", () => {
    expect(plan({}, []).kind).toBe("noPlaces");
  });
});

describe("curated festivals", () => {
  const names = async (country: string, lat: number, lng: number) =>
    (await curated.between({ country, lat, lng }, "", "")).events.map(
      (festival) => festival.name,
    );
  it("lists local festivals only near where they are held", async () => {
    expect(await names("Vietnam", 21.03, 105.85)).not.toContain(
      "Da Nang Fireworks Festival",
    );
    expect(await names("Vietnam", 16.06, 108.22)).toContain(
      "Da Nang Fireworks Festival",
    );
  });
  it("lists national festivals anywhere in the country", async () => {
    expect(await names("Nepal", 28.2, 83.98)).toContain("Dashain");
  });
});
