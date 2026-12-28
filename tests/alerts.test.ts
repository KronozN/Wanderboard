import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as runCron } from "@/app/api/cron/check-trips/route";
import { addDays } from "@/lib/engine/time";
import * as schema from "@/lib/server/schema";
import { hasAlerts, setAlerts } from "@/lib/server/tripAlerts";
import { checkTrips } from "@/lib/server/tripCheck";
import { createTrip, deleteTrip, getTrip } from "@/lib/server/trips";
import type { StoredTrip } from "@/lib/storedTrip";
import { dateAt } from "@/lib/timeZone";

// Real Postgres in this process. Weather, Google and email are faked.
const db = drizzle(new PGlite({ extensions: { postgis } }), { schema });
vi.mock("@/lib/server/db", () => ({ getDb: () => db }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/report", () => ({
  reportError,
  reportProviderFailure: vi.fn(),
}));

/** Tuesday 08:00 in Sydney, still Monday evening in UTC. */
const NOW = Date.parse("2027-03-01T21:00:00Z");
const TODAY = "2027-03-02";
const inDays = (count: number) => addDays(TODAY, count);
const HOUR = 60 * 60 * 1000;

const ALWAYS_OPEN = { periods: [{ open: { day: 0, hour: 0, minute: 0 } }] };
const PARK = {
  id: "park",
  displayName: { text: "Secret Garden" },
  location: { latitude: -33.87, longitude: 151.2 },
  primaryType: "park",
  businessStatus: "OPERATIONAL",
  regularOpeningHours: ALWAYS_OPEN,
};
const MUSEUM = { ...PARK, id: "museum", primaryType: "museum" };

let google: Record<string, object>;
let wetDates: string[];
let gusts: number;
let isWeatherDown: boolean;
let isEmailDown: boolean;
let lookups: string[];
let emails: { to: string; subject: string; text: string }[];

function forecast() {
  const time = Array.from({ length: 10 }, (_, day) =>
    Array.from(
      { length: 24 },
      (_, h) => `${inDays(day)}T${String(h).padStart(2, "0")}:00`,
    ),
  ).flat();
  const isWet = (at: string) => wetDates.includes(at.slice(0, 10));
  return {
    timezone: "Australia/Sydney",
    hourly: {
      time,
      precipitation_probability: time.map((at) => (isWet(at) ? 90 : 0)),
      precipitation: time.map((at) => (isWet(at) ? 2 : 0)),
      weather_code: time.map(() => 1),
      wind_gusts_10m: time.map((at) => (isWet(at) ? gusts : 5)),
    },
  };
}

async function fakeFetch(input: unknown, init?: RequestInit) {
  const url = String(input);
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });
  if (url.includes("open-meteo"))
    return isWeatherDown ? respond({}, 500) : respond(forecast());
  if (url.includes("resend")) {
    if (isEmailDown) return respond({}, 500);
    emails.push(JSON.parse(String(init?.body)));
    return respond({});
  }
  const id = url.split("/").at(-1)!;
  lookups.push(id);
  return google[id] ? respond(google[id]) : respond({}, 404);
}

const entry = (placeId: string, extra = {}) => ({
  id: crypto.randomUUID(),
  placeId,
  vibe: "nature" as const,
  start: 600,
  dur: 60,
  ...extra,
});
type Entries = StoredTrip["days"][number]["entries"];
const tripOn = (date: string, entries: Entries): StoredTrip => ({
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
  travellers: 1,
  days: [{ date, entries }],
});
async function watch(stored: StoredTrip, owner = "ana"): Promise<string> {
  const id = crypto.randomUUID();
  await createTrip(db, owner, { id, rev: 1, trip: stored, versions: [] });
  await setAlerts(db, owner, id, true);
  return id;
}
/** As if the last check was yesterday. */
const nextDay = () =>
  db
    .update(schema.tripAlert)
    .set({ checkedAt: new Date(Date.now() - 24 * HOUR) });
const check = () => checkTrips(db, NOW);

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.insert(schema.user).values(
    ["ana", "ben"].map((id) => ({
      id,
      name: "",
      email: `${id}@example.com`,
    })),
  );
  vi.stubGlobal("fetch", fakeFetch);
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test");
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("EMAIL_FROM", "Wanderboard <hi@example.com>");
  vi.stubEnv("BETTER_AUTH_URL", "https://wander.example");
}, 60_000);

beforeEach(async () => {
  await db.delete(schema.trip);
  google = { park: PARK, museum: MUSEUM };
  wetDates = [];
  gusts = 5;
  isWeatherDown = isEmailDown = false;
  lookups = [];
  emails = [];
  reportError.mockClear();
});

describe("what is emailed", () => {
  it("tells the owner about rain on an outdoor stop, without place names", async () => {
    wetDates = [inDays(2)];
    const id = await watch(
      tripOn(inDays(2), [entry("park"), entry("museum", { start: 700 })]),
    );
    const before = await getTrip(db, "ana", id);
    expect(await check()).toEqual({ checked: 1, emailed: 1, failed: 0 });
    const [{ to, subject, text }] = emails;
    expect(to).toBe("ana@example.com");
    expect(subject).toBe("Check your trip: 1 day in Sydney");
    expect(text).toContain("Day 1 (Thu, 4 Mar), 10:00: 90% chance of rain");
    expect(text).toContain(`https://wander.example/trips/${id}`);
    expect(text.match(/^- /gm)).toHaveLength(1); // the museum is indoors
    expect(text).not.toContain("Secret Garden");
    expect(await getTrip(db, "ana", id)).toEqual(before);
  });
  it.each([
    ["listed as closed", { ...PARK, businessStatus: "CLOSED_TEMPORARILY" }],
    ["gone from Google", undefined],
  ])("tells about a place that is %s", async (_what, place) => {
    google = place ? { park: place } : {};
    await watch(tripOn(inDays(3), [entry("park")]));
    await check();
    expect(emails[0].text).toContain("Google lists this place as closed.");
  });
  it("tells about changed opening hours, even without a forecast", async () => {
    isWeatherDown = true;
    google.park = {
      ...PARK,
      regularOpeningHours: {
        periods: [{ open: { day: 5, hour: 14 }, close: { day: 5, hour: 18 } }],
      },
    };
    await watch(tripOn(inDays(3), [entry("park")]));
    await check();
    expect(emails[0].text).toContain("Not open for the whole visit");
  });
  it("says nothing when all is well, or the traveller already knows", async () => {
    await watch(tripOn(inDays(1), [entry("park")]));
    google.museum = { ...MUSEUM, businessStatus: "CLOSED_PERMANENTLY" };
    await watch(
      tripOn(inDays(1), [
        entry("museum", { reportedClosed: true }),
        entry("museum", { done: true }),
      ]),
    );
    expect(await check()).toEqual({ checked: 2, emailed: 0, failed: 0 });
  });
});

describe("how often", () => {
  it("emails each problem once, but tells when it gets worse", async () => {
    wetDates = [inDays(2)];
    await watch(tripOn(inDays(2), [entry("park")]));
    await check();
    await nextDay();
    lookups = [];
    expect((await check()).emailed).toBe(0);
    expect(lookups).toEqual([]);

    gusts = 100;
    await nextDay();
    expect((await check()).emailed).toBe(1);
    expect(emails[1].text).toContain("Gusts up to 100 km/h");
  });
  it("checks a trip once when the schedule starts twice", async () => {
    wetDates = [inDays(2)];
    await watch(tripOn(inDays(2), [entry("park")]));
    await Promise.all([check(), check()]);
    await check();
    expect(emails).toHaveLength(1);
  });
  it("tries again the next day when the email fails", async () => {
    wetDates = [inDays(2)];
    isEmailDown = true;
    await watch(tripOn(inDays(2), [entry("park")]));
    expect(await check()).toEqual({ checked: 1, emailed: 0, failed: 1 });
    isEmailDown = false;
    await nextDay();
    expect((await check()).emailed).toBe(1);
  });
  it("keeps going when one trip fails", async () => {
    wetDates = [inDays(2)];
    google.broken = { bad: true };
    await watch(tripOn(inDays(2), [entry("park")]));
    isEmailDown = false;
    const original = fakeFetch;
    vi.stubGlobal("fetch", (input: unknown, init?: RequestInit) =>
      String(input).endsWith("/broken")
        ? Promise.resolve(new Response("{}", { status: 500 }))
        : original(input, init),
    );
    await watch(tripOn(inDays(2), [entry("broken")]), "ben");
    expect(await check()).toEqual({ checked: 2, emailed: 1, failed: 1 });
    expect(reportError).toHaveBeenCalledOnce();
    vi.stubGlobal("fetch", fakeFetch);
  });
});

describe("what is looked up", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 0],
    [3, 1],
    [6, 0],
    [7, 1],
    [8, 0],
  ])("%i days ahead in dry weather: %i lookups", async (days, expected) => {
    await watch(tripOn(inDays(days), [entry("park")]));
    await check();
    expect(lookups).toHaveLength(expected);
  });
  it("ignores bad weather outside the visit", async () => {
    wetDates = [inDays(4)];
    await watch(tripOn(inDays(5), [entry("park")]));
    await check();
    expect(lookups).toEqual([]);
  });
  it("skips past and far-off trips, and those without alerts", async () => {
    wetDates = [inDays(2)];
    await watch(tripOn(inDays(-3), [entry("park")]));
    await watch(tripOn(inDays(30), [entry("park")]));
    const id = await watch(tripOn(inDays(2), [entry("park")]));
    await setAlerts(db, "ana", id, false);
    expect(await check()).toEqual({ checked: 0, emailed: 0, failed: 0 });
  });
});

describe("turning alerts on and off", () => {
  it("is only for the trip's owner, and off at first", async () => {
    const id = crypto.randomUUID();
    const trip = tripOn(inDays(2), []);
    await createTrip(db, "ana", { id, rev: 1, trip, versions: [] });
    expect(await hasAlerts(db, "ana", id)).toBe(false);
    await expect(setAlerts(db, "ben", id, true)).rejects.toThrow("not found");
    await expect(hasAlerts(db, "ben", id)).rejects.toThrow("not found");
    await setAlerts(db, "ana", id, true);
    await setAlerts(db, "ana", id, true);
    expect(await hasAlerts(db, "ana", id)).toBe(true);
  });
  it("goes with the trip and the account", async () => {
    const id = await watch(tripOn(inDays(2), []));
    await deleteTrip(db, "ana", id);
    await watch(tripOn(inDays(2), []), "ben");
    await db.delete(schema.user).where(eq(schema.user.id, "ben"));
    expect(await db.select().from(schema.tripAlert)).toEqual([]);
  });
});

describe("the schedule's address", () => {
  const call = (authorization?: string) =>
    runCron(
      new NextRequest("http://localhost/api/cron/check-trips", {
        headers: authorization ? { authorization } : {},
      }),
    );
  it("answers only to the secret, and never without one set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "a-long-secret");
    expect((await call()).status).toBe(401);
    // More wrong tries than the limit allows must not lock the scheduler out.
    for (let i = 0; i < 12; i++)
      expect((await call("Bearer wrong")).status).toBe(401);
    const response = await call("Bearer a-long-secret");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      checked: 0,
      emailed: 0,
      failed: 0,
    });
  });
});

it("knows the local date on both sides of UTC", () => {
  expect(dateAt(NOW, { timeZone: "Australia/Sydney", lng: 0 })).toBe(TODAY);
  expect(dateAt(NOW, { timeZone: "America/New_York", lng: 0 })).toBe(
    "2027-03-01",
  );
  expect(dateAt(NOW, { lng: 151.2 })).toBe(TODAY);
});
