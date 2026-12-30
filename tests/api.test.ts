import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getEvents } from "@/app/api/events/route";
import { GET as getPlaces } from "@/app/api/places/route";
import { GET as getDetails } from "@/app/api/places/details/route";
import { GET as getWeather } from "@/app/api/weather/route";
import { apiRoute } from "@/lib/http";
import { geocode } from "@/lib/providers/photon";
import { createRateLimiter } from "@/lib/rateLimit";

const request = (path: string, address = "1.1.1.1") =>
  new NextRequest(`http://localhost${path}`, {
    headers: { "x-forwarded-for": address },
  });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const googlePlace = (id: string, extra = {}) => ({
  id,
  displayName: { text: id },
  rating: 4.5,
  userRatingCount: 100,
  location: { latitude: -33.87, longitude: 151.2 },
  ...extra,
});

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test");
  vi.stubEnv("TICKETMASTER_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("request validation", () => {
  it.each(["", "?lat=&lng=", "?lat=1", "?lat=91&lng=0", "?lat=x&lng=0"])(
    "refuses coordinates %j without calling the provider",
    async (query) => {
      expect((await getWeather(request(`/api/weather${query}`))).status).toBe(
        400,
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["2027-02-31", "2027-03-01"],
    ["2027-13-45", "2027-13-46"],
    ["2027-03-02", "2027-03-01"],
    ["2027-03-01", "2027-04-01"],
    ["", ""],
  ])("refuses dates %s to %s", async (start, end) => {
    const query = `?lat=0&lng=0&start=${start}&end=${end}`;
    expect((await getEvents(request(`/api/events${query}`))).status).toBe(400);
  });
  it("accepts a full 31-day range", async () => {
    fetchMock.mockImplementation(async () => json({}));
    const query = "?lat=0&lng=0&start=2027-03-01&end=2027-03-31";
    expect((await getEvents(request(`/api/events${query}`))).status).toBe(200);
  });
});

it("refuses a body that is too large before reading it", async () => {
  const handler = vi.fn(async () => new Response());
  const route = apiRoute({ perClient: 5, total: 5 }, handler);
  const response = await route(
    new NextRequest("http://localhost/api/x", {
      method: "POST",
      headers: { "content-length": "30000000" },
    }),
  );
  expect(response.status).toBe(413);
  expect(handler).not.toHaveBeenCalled();
});

describe("rate limits", () => {
  it("limits each client, then lets them back in after a minute", () => {
    let time = 0;
    const wait = createRateLimiter({ perClient: 2, total: 10 }, () => time);
    expect([wait("a"), wait("a"), wait("a")]).toEqual([0, 0, 60]);
    expect(wait("b")).toBe(0);
    time = 60_000;
    expect(wait("a")).toBe(0);
  });
  it("limits everyone together, without counting refused requests", () => {
    const wait = createRateLimiter({ perClient: 1, total: 2 }, () => 0);
    expect(wait("a")).toBe(0);
    expect(wait("a")).toBe(60);
    expect(wait("b")).toBe(0);
    expect(wait("c")).toBe(60);
  });
  it("answers 429, and ignores addresses the client made up", async () => {
    const limited = apiRoute({ perClient: 1, total: 10 }, async () => json({}));
    expect((await limited(request("/", "9.9.9.1, 1.1.1.1"))).status).toBe(200);
    const refused = await limited(request("/", "9.9.9.2, 1.1.1.1"));
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("provider results", () => {
  const PLACES = "/api/places?lat=-33.87&lng=151.2&radius=5";

  it("says which places are missing when some searches fail", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      String(init?.body).includes("museum")
        ? json({ error: { message: "secret project 42" } }, 500)
        : json({ places: [googlePlace("a")] }),
    );
    const { places, warnings } = await (
      await getPlaces(request(PLACES))
    ).json();
    expect(places).toHaveLength(1);
    expect(warnings).toEqual([expect.stringContaining("culture")]);
  });
  it("keeps a provider's own error text out of the response", async () => {
    fetchMock.mockImplementation(async () =>
      json({ error: { message: "secret project 42" } }, 403),
    );
    const response = await getPlaces(request(PLACES));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("secret");
  });
  it("reports a timeout, and gives every provider one", async () => {
    fetchMock.mockRejectedValue(new DOMException("late", "TimeoutError"));
    const response = await getPlaces(request(PLACES));
    expect(response.status).toBe(504);
    await expect(geocode("Rome")).rejects.toThrow("too long");
    for (const [, init] of fetchMock.mock.calls)
      expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
  it("logs a missing key for us, and tells travellers only what they need", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await getPlaces(request(PLACES));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Places aren't available right now. Try again later.",
    });
    expect(log.mock.calls.join()).toContain("GOOGLE_PLACES_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
    log.mockRestore();
  });
  it("drops results without a usable position", async () => {
    fetchMock.mockImplementation(async () =>
      json({
        places: [
          googlePlace("good"),
          googlePlace("none", { location: {} }),
          googlePlace("off the map", {
            location: { latitude: 123, longitude: 0 },
          }),
        ],
      }),
    );
    const { places } = await (await getPlaces(request(PLACES))).json();
    expect(places.map((place: { id: string }) => place.id)).toEqual(["good"]);
  });
  it("looks places up by id, and leaves out ones that are gone", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith("/gone")
        ? json({}, 404)
        : json(googlePlace("renamed", { userRatingCount: 3 })),
    );
    const response = await getDetails(
      request("/api/places/details?ids=kept,gone"),
    );
    const { places } = await response.json();
    expect(places).toMatchObject([{ id: "kept", reviews: 3 }]);
  });
  it.each([
    "",
    "a/../b",
    "a,",
    Array(41)
      .fill(0)
      .map((_, i) => i)
      .join(),
  ])("refuses to look up the ids %j", async (ids) => {
    const path = `/api/places/details?ids=${encodeURIComponent(ids)}`;
    expect((await getDetails(request(path))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("reports failed and shortened event lists", async () => {
    const query =
      "/api/events?lat=0&lng=0&country=X&start=2027-03-01&end=2027-03-02";
    const warningsFor = async (response: Response) => {
      fetchMock.mockResolvedValueOnce(response);
      return (await (await getEvents(request(query))).json()).warnings;
    };
    expect(await warningsFor(json({}, 500))).toEqual([
      expect.stringContaining("Ticketmaster could not be checked"),
    ]);
    expect(await warningsFor(json({ page: { totalElements: 5 } }))).toEqual([
      expect.stringContaining("more events"),
    ]);
  });
  it("marks days with missing forecast figures, and uses the commercial server with a key", async () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "paid");
    fetchMock.mockResolvedValue(
      json({
        hourly: {
          time: ["2027-03-01T09:00", "2027-03-02T09:00"],
          precipitation_probability: [10, null],
          precipitation: [0, 0],
          weather_code: [1, 1],
          wind_gusts_10m: [5, 5],
        },
      }),
    );
    const response = await getWeather(request("/api/weather?lat=0&lng=0"));
    expect((await response.json()).incompleteDates).toEqual(["2027-03-02"]);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "https://customer-api.open-meteo.com/",
    );
  });
});
