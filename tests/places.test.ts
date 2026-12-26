import { beforeEach, describe, expect, it, vi } from "vitest";

const place = (id: string) => ({ id, name: id, vibe: "city", fetchedAt: "" });
const refs = (...ids: string[]) =>
  ids.map((placeId) => ({ placeId, vibe: "food" as const }));
const AREA = { centre: { lat: 1, lng: 2 }, radius: 15 };

let requested: string[];
let places: typeof import("@/lib/places");
beforeEach(async () => {
  requested = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requested.push(url);
    const ids = new URL(url, "http://x").searchParams.get("ids")?.split(",");
    const found = ids?.filter((id) => id !== "gone") ?? ["a", "b", "c", "d"];
    return Response.json({ places: found.map(place), warnings: [] });
  });
  vi.resetModules(); // each test starts with nothing remembered
  places = await import("@/lib/places");
});

describe("finding the details of stored places", () => {
  it("searches the area once for a big trip, and looks up only the rest", async () => {
    const found = await places.resolvePlaces(
      refs("a", "b", "c", "d", "e"),
      AREA,
    );
    expect(requested).toHaveLength(2);
    expect(requested[1]).toBe("/api/places/details?ids=e");
    expect([...found.values()].map(({ vibe }) => vibe)).toEqual(
      Array(5).fill("food"),
    );
  });
  it("looks up a few places directly, and only once", async () => {
    await places.resolvePlaces(refs("a", "b"), AREA);
    await places.resolvePlaces(refs("b", "a"), AREA);
    expect(requested).toEqual(["/api/places/details?ids=a,b"]);
  });
  it("marks a place Google no longer has as closed", async () => {
    const found = await places.resolvePlaces(refs("gone"), AREA);
    expect(found.get("gone")).toMatchObject({ closed: true, lat: 1, lng: 2 });
  });
});
