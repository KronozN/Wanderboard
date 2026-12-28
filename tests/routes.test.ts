import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/routes/route";
import { moveEntry, reflowChanged } from "@/lib/engine/edit";
import { applyRetiming, findRetimings } from "@/lib/engine/retime";
import { dayIssues, newEntry, reflow } from "@/lib/engine/schedule";
import type { RouteResult } from "@/lib/route";
import {
  legsOf,
  resolveRoutes,
  timetableDate,
  travelTimeFrom,
} from "@/lib/routes";
import { toStoredTrip } from "@/lib/storedTrip";
import { toMoment } from "@/lib/timeZone";
import type { Place, Trip } from "@/lib/types";

const TODAY = "2027-03-01";
const place = (id: string, extra: Partial<Place> = {}): Place => ({
  id,
  name: id,
  vibe: "culture",
  rating: 4.5,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "",
  lat: -33.87,
  lng: 151.2,
  exposure: "indoor",
  visitMins: 60,
  fetchedAt: "",
  ...extra,
});
const FAR = { lat: -33.92 };
const day = (date: string, places: Place[]) => ({
  date,
  festivals: [],
  entries: reflow(places.map(newEntry), date),
});
const tripOf = (days: Trip["days"]): Trip => ({
  id: "t",
  name: "T",
  location: { id: "l", label: "Sydney", lat: -33.87, lng: 151.2, country: "" },
  radius: 15,
  style: "comfort",
  pace: "balanced",
  vibes: [],
  wheelchair: false,
  travellers: 1,
  days,
  rev: 1,
  updatedAt: "",
  versions: [],
});
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the routes API", () => {
  const leg = {
    from: "a",
    to: "b",
    mode: "transit",
    departure: "2027-03-01T00:00:00.000Z",
  };
  const post = (body: unknown) =>
    POST(
      new NextRequest("http://localhost/api/routes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  /** Answers like Google, by travel mode. */
  const google = (answers: Record<string, unknown>) =>
    fetchMock.mockImplementation(async (_url, init) => {
      const { travelMode } = JSON.parse(String(init?.body));
      const answer = answers[travelMode];
      return answer === "error" ? respond({}, 500) : respond(answer ?? {});
    });
  const route = (duration: string, ...modes: string[]) => ({
    routes: [
      {
        duration,
        legs: [{ steps: modes.map((travelMode) => ({ travelMode })) }],
      },
    ],
  });
  const resultFor = async (extra = {}) =>
    (await (await post({ legs: [{ ...leg, ...extra }] })).json()).results[0];
  const askedModes = () =>
    fetchMock.mock.calls.map(
      ([, init]) => JSON.parse(String(init?.body)).travelMode,
    );

  it("finds public transport, leaving when the traveller does", async () => {
    google({ TRANSIT: route("754s", "WALK", "TRANSIT") });
    expect(await resultFor()).toEqual({
      mode: "transit",
      minutes: 13,
      rides: [{ line: [], stops: [] }],
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      origin: { placeId: "a" },
      destination: { placeId: "b" },
      travelMode: "TRANSIT",
      departureTime: leg.departure,
    });
  });
  it("keeps the line, and where to get on and off", async () => {
    const at = (latitude: number, longitude: number) => ({
      location: { latLng: { latitude, longitude } },
    });
    const ride = {
      travelMode: "TRANSIT",
      transitDetails: {
        transitLine: { nameShort: "T1", name: "North Shore Line" },
        stopDetails: {
          departureStop: at(-33.8, 151.1),
          arrivalStop: at(-33.9, 151.2),
        },
      },
    };
    google({
      TRANSIT: {
        routes: [
          {
            duration: "60s",
            legs: [{ steps: [{ travelMode: "WALK" }, ride] }],
          },
        ],
      },
    });
    expect((await resultFor()).rides).toEqual([
      {
        line: ["T1", "North Shore Line"],
        stops: [
          { lat: -33.8, lng: 151.1 },
          { lat: -33.9, lng: 151.2 },
        ],
      },
    ]);
  });
  it.each([
    ["nothing", undefined],
    ["only a long walk", route("9000s", "WALK")],
  ])("drives when public transport offers %s", async (_what, transit) => {
    google({ TRANSIT: transit, DRIVE: route("600s", "DRIVE") });
    expect(await resultFor()).toEqual({ mode: "drive", minutes: 10 });
  });
  it("walks short legs, in one lookup", async () => {
    google({ WALK: route("300s", "WALK") });
    expect(await resultFor({ mode: "walk" })).toEqual({
      mode: "walk",
      minutes: 5,
    });
    expect(askedModes()).toEqual(["WALK"]);
  });
  it("tells no way there from a failed lookup, and keeps the other legs", async () => {
    google({ TRANSIT: "error", WALK: route("60s", "WALK") });
    const { results } = await (
      await post({ legs: [leg, { ...leg, mode: "walk" }] })
    ).json();
    expect(results).toEqual(["failed", { mode: "walk", minutes: 1 }]);
    google({});
    expect(await resultFor()).toBe("none");
  });
  it.each([
    ["no legs", []],
    ["too many legs", Array(31).fill(leg)],
    ["a place id that can't be one", [{ ...leg, from: "../a" }]],
    ["an impossible time", [{ ...leg, departure: "tomorrow" }]],
    ["a mode we don't offer", [{ ...leg, mode: "fly" }]],
  ])("refuses %s, without calling Google", async (_problem, legs) => {
    expect((await post({ legs })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("which legs are looked up", () => {
  it("skips past days, visited stops and closed places", () => {
    const places = ["a", "b", "c"].map((id) => place(id));
    const visited = day(TODAY, places);
    visited.entries[1].done = true;
    const trip = tripOf([
      day("2027-02-28", places),
      visited,
      day("2027-03-02", [places[0], place("shut", { closed: true })]),
    ]);
    expect(legsOf(trip, TODAY).map(({ from, to }) => from + to)).toEqual([
      "bc",
    ]);
  });
  it("walks near legs, and leaves when the visit before ends", () => {
    const [near, far] = legsOf(
      tripOf([day(TODAY, [place("a"), place("b"), place("c", FAR)])]),
      TODAY,
      "Australia/Sydney",
    );
    expect([near.mode, far.mode]).toEqual(["walk", "transit"]);
    // 09:00 plus an hour, in Sydney's summer time.
    expect(near.departure).toBe("2027-02-28T23:00:00.000Z");
  });
  it("uses the same weekday sooner when the timetable isn't out", () => {
    expect(timetableDate("2027-05-01", TODAY)).toBe("2027-05-01");
    const typical = timetableDate("2027-12-25", TODAY);
    expect(typical <= "2027-06-07").toBe(true);
    expect(new Date(typical).getUTCDay()).toBe(
      new Date("2027-12-25").getUTCDay(),
    );
  });
  it("asks once for each leg, but tries failed ones again", async () => {
    const legs = legsOf(
      tripOf([day(TODAY, [place("x"), place("y"), place("z")])]),
      TODAY,
    );
    const walk = { mode: "walk", minutes: 4 };
    fetchMock.mockImplementation(async () =>
      respond({ results: [walk, "failed"] }),
    );
    // Both at once, as React does in development.
    const [found] = await Promise.all([
      resolveRoutes(legs),
      resolveRoutes(legs),
    ]);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect([...found.values()]).toEqual([walk, "failed"]);

    fetchMock.mockImplementation(async () => respond({ results: [walk] }));
    expect([...(await resolveRoutes(legs)).values()]).toEqual([walk, walk]);
    const [, init] = fetchMock.mock.calls[1];
    expect(JSON.parse(String(init?.body)).legs).toMatchObject([
      { from: "y", to: "z" },
    ]);
  });
  it("falls back to estimates when the server can't be reached", async () => {
    const [from, to] = [place("p"), place("q", FAR)];
    const legs = legsOf(tripOf([day(TODAY, [from, to])]), TODAY);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const travel = travelTimeFrom(await resolveRoutes(legs));
    expect(travel(from, to, TODAY)).toBe(
      reflow([newEntry(from), newEntry(to)], TODAY)[1].travel,
    );
  });
});

describe("local time", () => {
  it.each([
    ["summer time", "2027-01-15", "Australia/Sydney", "2027-01-14T22:00"],
    ["winter time", "2027-07-15", "Australia/Sydney", "2027-07-14T23:00"],
    [
      "the day clocks change",
      "2027-04-04",
      "Australia/Sydney",
      "2027-04-03T23:00",
    ],
    ["part-hour zones", "2027-01-15", "Asia/Kathmandu", "2027-01-15T03:15"],
    ["the Americas", "2027-01-15", "America/New_York", "2027-01-15T14:00"],
  ])("knows 09:00 in %s", (_what, date, timeZone, expected) => {
    expect(toMoment(date, 9 * 60, { timeZone, lng: 0 })).toBe(
      `${expected}:00.000Z`,
    );
  });
  it("estimates from the longitude without a time zone", () => {
    expect(toMoment("2027-01-15", 9 * 60, { lng: 151.2 })).toBe(
      "2027-01-14T23:00:00.000Z",
    );
  });
});

describe("new times", () => {
  const OTHER = "2027-03-02";
  const slow = () => 45;
  const trip = tripOf([
    day(TODAY, [place("a"), place("b"), place("c")]),
    day(OTHER, [place("d"), place("e")]),
  ]);

  /** The trip as it looks once real routes are known. Start times stay. */
  const routed = (source: Trip): Trip => ({
    ...source,
    days: source.days.map((item) => ({
      ...item,
      entries: item.entries.map((entry, i) => ({
        ...entry,
        travel: i ? slow() : 0,
      })),
    })),
  });

  it("are suggested, not applied, and fix the day", () => {
    const before = routed(trip);
    const copy = structuredClone(before);
    const retimings = findRetimings(before, slow, TODAY);
    expect(before).toEqual(copy);
    expect(retimings.map(({ dayIndex }) => dayIndex)).toEqual([0, 1]);
    expect(retimings[0].moves.map(({ newStart }) => newStart)).toEqual([
      10 * 60 + 45,
      12 * 60 + 30,
    ]);

    const after = applyRetiming(before, retimings[0]);
    expect(dayIssues(after.days[0].entries, TODAY)).toEqual([]);
    expect(after.days[1]).toBe(before.days[1]);
    expect(findRetimings(after, slow, TODAY)).toHaveLength(1);
  });
  it("aren't suggested for past days, or when a locked stop is the problem", () => {
    const locked = structuredClone(routed(trip));
    for (const { entries } of locked.days)
      for (const entry of entries) entry.lockedAt = entry.start;
    expect(findRetimings(locked, slow, TODAY)).toEqual([]);
    expect(findRetimings(routed(trip), slow, "2027-04-01")).toEqual([]);
  });
  it("say when they would cause another problem", () => {
    const hours: Place["hours"] = [[1440 + 8 * 60, 1440 + 11 * 60 + 15]];
    const closing = routed(
      tripOf([day(TODAY, [place("a"), place("b", { hours })])]),
    );
    const [retiming] = findRetimings(closing, slow, TODAY);
    expect(retiming.newIssues).toMatchObject([{ kind: "closed" }]);
  });
  it("don't spread to days an edit didn't touch", () => {
    const { days } = routed(trip);
    const [, , last] = days[0].entries;
    const edited = reflowChanged(
      days,
      moveEntry(days, last.id, 0, days[0].entries[0].id),
      slow,
    );
    expect(edited[0].entries[1].start).toBe(10 * 60 + 45);
    expect(edited[1]).toBe(days[1]);
  });
});

it("never stores travel times", () => {
  const routes = new Map<string, RouteResult>();
  const trip = tripOf([day(TODAY, [place("a"), place("b", FAR)])]);
  expect(
    travelTimeFrom(routes)(place("a"), place("b", FAR), TODAY),
  ).toBeGreaterThan(0);
  expect(JSON.stringify(toStoredTrip(trip))).not.toContain('travel"');
});
