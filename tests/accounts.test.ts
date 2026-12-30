import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAccount } from "@/app/api/account/route";
import * as authRoute from "@/app/api/auth/[...all]/route";
import { GET as getHealth } from "@/app/api/health/route";
import * as feedbackRoute from "@/app/api/feedback/route";
import * as placeFeedbackRoute from "@/app/api/feedback/[placeId]/route";
import * as savedRoute from "@/app/api/saved/route";
import * as savedPlaceRoute from "@/app/api/saved/[placeId]/route";
import * as tripsRoute from "@/app/api/trips/route";
import * as tripRoute from "@/app/api/trips/[id]/route";
import * as sharedRoute from "@/app/api/shared/[token]/route";
import * as shareRoute from "@/app/api/trips/[id]/share/route";
import * as restoreRoute from "@/app/api/trips/[id]/restore/route";
import { newEntry } from "@/lib/engine/schedule";
import * as schema from "@/lib/server/schema";
import { toStoredTrip } from "@/lib/storedTrip";
import type { Place, Trip } from "@/lib/types";

// Real Postgres and PostGIS, running in this process, behind the real routes. Only email is faked.
const db = drizzle(new PGlite({ extensions: { postgis } }), { schema });
vi.mock("@/lib/server/db", () => ({ getDb: () => db }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/report", () => ({
  reportError,
  reportProviderFailure: vi.fn(),
}));

const ORIGIN = "http://localhost:3000";
const PLACE: Place = {
  id: "ChIJ_place-1",
  name: "Secret Garden",
  vibe: "nature",
  rating: 4.5,
  reviews: 1000,
  ratingSource: "stars",
  blurb: "Google's description",
  address: "1 Google Street",
  lat: -33.87,
  lng: 151.2,
  exposure: "outdoor",
  visitMins: 60,
  fetchedAt: "2027-01-01T00:00:00Z",
};
const TRIP: Trip = {
  id: "ignored",
  name: "1 day in Sydney",
  location: {
    id: "R1",
    label: "Sydney, Australia",
    lat: -33.8688,
    lng: 151.2093,
    country: "Australia",
  },
  radius: 15,
  style: "comfort",
  pace: "balanced",
  vibes: ["nature"],
  wheelchair: false,
  travellers: 3,
  budget: 1000 / 3,
  days: [
    {
      date: "2027-03-01",
      festivals: [],
      entries: [{ ...newEntry(PLACE), notes: "Bring water" }],
    },
  ],
  rev: 1,
  updatedAt: "",
  versions: [],
};
const stored = toStoredTrip(TRIP);
const named = (name: string) => ({ ...stored, name });
const withoutStops = { ...stored, days: [{ date: "2027-03-01", entries: [] }] };

interface Call {
  method?: string;
  body?: unknown;
  cookie?: string;
}
const request = (path: string, { method = "GET", body, cookie }: Call = {}) =>
  new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: {
      origin: ORIGIN,
      ...(body !== undefined && { "content-type": "application/json" }),
      ...(cookie && { cookie }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const withParams = <T>(params: T) => ({ params: Promise.resolve(params) });
const NO_PARAMS = withParams({});

const answer = (cookie: string, liked: unknown) =>
  placeFeedbackRoute.PUT(
    request(`/api/feedback/${PLACE.id}`, {
      method: "PUT",
      body: { vibe: "nature", liked },
      cookie,
    }),
    withParams({ placeId: PLACE.id }),
  );

const list = (cookie?: string) =>
  tripsRoute.GET(request("/api/trips", { cookie }), NO_PARAMS);
const create = (
  cookie: string,
  id: string,
  trip: unknown = stored,
  { rev = 1, versions = [] }: { rev?: number; versions?: unknown[] } = {},
) =>
  tripsRoute.POST(
    request("/api/trips", {
      method: "POST",
      body: { id, rev, trip, versions },
      cookie,
    }),
    NO_PARAMS,
  );
const read = (cookie: string, id: string) =>
  tripRoute.GET(request(`/api/trips/${id}`, { cookie }), withParams({ id }));
const update = (cookie: string, id: string, body: unknown) =>
  tripRoute.PUT(
    request(`/api/trips/${id}`, { method: "PUT", body, cookie }),
    withParams({ id }),
  );
const remove = (cookie: string, id: string) =>
  tripRoute.DELETE(
    request(`/api/trips/${id}`, { method: "DELETE", cookie }),
    withParams({ id }),
  );
const restore = (cookie: string, id: string, body: unknown) =>
  restoreRoute.POST(
    request(`/api/trips/${id}/restore`, { method: "POST", body, cookie }),
    withParams({ id }),
  );

const sentEmails: { to: string; text: string }[] = [];
let emailIsDown = false;

async function requestLink(email: string): Promise<string> {
  const response = await authRoute.POST(
    request("/api/auth/sign-in/magic-link", {
      method: "POST",
      body: { email },
    }),
  );
  expect(response.status).toBe(200);
  const text = sentEmails.findLast(({ to }) => to === email)!.text;
  return /http\S+/.exec(text)![0].replace(ORIGIN, "");
}
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
const signIn = async (email: string) =>
  cookieFrom(await authRoute.GET(request(await requestLink(email))));

/** What the fake Google answers when a sign-in is completed. */
let googleTokens: Record<string, unknown>;

async function signInWithGoogle(email: string): Promise<string> {
  const start = await authRoute.POST(
    request("/api/auth/sign-in/social", {
      method: "POST",
      body: { provider: "google", callbackURL: "/trips" },
    }),
  );
  const { searchParams } = new URL((await start.json()).url);
  const encode = (part: unknown) =>
    Buffer.from(JSON.stringify(part)).toString("base64url");
  const claims = {
    iss: "https://accounts.google.com",
    aud: "test-client",
    sub: `google-${email}`,
    exp: Math.floor(Date.now() / 1000) + 3600,
    nonce: searchParams.get("nonce"),
    name: "Gia",
    email,
    email_verified: true,
  };
  googleTokens = {
    access_token: "readable-access-token",
    id_token: `${encode({ alg: "RS256" })}.${encode(claims)}.signature`,
    expires_in: 3600,
    token_type: "Bearer",
  };
  const query = new URLSearchParams({
    code: "code",
    state: searchParams.get("state")!,
  });
  return cookieFrom(
    await authRoute.GET(
      request(`/api/auth/callback/google?${query}`, {
        cookie: cookieFrom(start),
      }),
    ),
  );
}

let ana: string;
let ben: string;

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_URL", ORIGIN);
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    "test-secret-that-is-at-least-32-characters",
  );
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("EMAIL_FROM", "Wanderboard <hello@example.test>");
  vi.stubEnv("GOOGLE_CLIENT_ID", "test-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "test");
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    if (String(url) === "https://oauth2.googleapis.com/token")
      return Response.json(googleTokens);
    if (url !== "https://api.resend.com/emails") throw new Error(String(url));
    if (emailIsDown) return new Response("{}", { status: 403 });
    sentEmails.push(JSON.parse(String(init.body)));
    return new Response("{}");
  });
  await migrate(db, { migrationsFolder: "drizzle" });
  ana = await signIn("ana@example.test");
  ben = await signIn("ben@example.test");
  // Set up by now, but not offered unless a test says so.
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
}, 30_000);

let id: string;
beforeEach(async () => {
  id = crypto.randomUUID();
  expect((await create(ana, id)).status).toBe(200);
});

describe("signing in", () => {
  it("says who is signed in, and what is offered", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const account = async (cookie?: string) =>
      (await getAccount(request("/api/account", { cookie }))).json();
    expect(await account(ana)).toMatchObject({ available: false, user: null });
    vi.stubEnv("DATABASE_URL", "postgres://test");
    expect(await account(ana)).toEqual({
      available: true,
      google: false,
      alerts: false,
      user: { email: "ana@example.test" },
    });
    expect((await account()).user).toBeNull();
  });
  it("refuses account data without a session", async () => {
    expect((await list()).status).toBe(401);
    expect((await list("better-auth.session_token=made-up")).status).toBe(401);
  });
  it("lets an emailed link work only once", async () => {
    const link = await requestLink("once@example.test");
    expect(cookieFrom(await authRoute.GET(request(link)))).toContain("session");
    expect(cookieFrom(await authRoute.GET(request(link)))).not.toContain(
      "session_token",
    );
  });
  it("sends one address only 3 unused links at a time, whoever asks", async () => {
    const ask = async (email: string, from: number) => {
      const req = request("/api/auth/sign-in/magic-link", {
        method: "POST",
        body: { email },
      });
      req.headers.set("x-forwarded-for", `9.9.9.${from}`);
      return (await authRoute.POST(req)).status;
    };
    const received = () =>
      sentEmails.filter(({ to }) => to.toLowerCase() === "flood@example.test");
    const statuses = [];
    for (let i = 0; i < 5; i++)
      statuses.push(
        await ask(i % 2 ? "FLOOD@example.test" : "flood@example.test", i),
      );
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    expect(received()).toHaveLength(3);
    expect(await ask("other@example.test", 9)).toBe(200);

    await db.update(schema.verification).set({ expiresAt: new Date(0) });
    expect(await ask("flood@example.test", 10)).toBe(200);
  });
  it("does not count links that could not be emailed", async () => {
    const email = "undelivered@example.test";
    const delivered = await requestLink(email);
    const failures = [];
    emailIsDown = true;
    for (let i = 0; i < 3; i++) {
      const response = await authRoute.POST(
        request("/api/auth/sign-in/magic-link", {
          method: "POST",
          body: { email },
        }),
      );
      failures.push(response.status);
    }
    emailIsDown = false;
    expect(failures.every((status) => status >= 500)).toBe(true);

    await requestLink(email);
    expect(cookieFrom(await authRoute.GET(request(delivered)))).toContain(
      "session_token",
    );
  });
  it("does not keep the link's token in readable form", async () => {
    const link = await requestLink("hashed@example.test");
    const token = new URL(link, ORIGIN).searchParams.get("token")!;
    const rows = await db.select().from(schema.verification);
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain(token);
  });
});

describe("what a sign-in leaves behind", () => {
  it("never keeps Google's identity token, on the first sign-in or later ones", async () => {
    const email = "gia@example.test";
    for (const _attempt of ["first", "later"]) {
      expect((await list(await signInWithGoogle(email))).status).toBe(200);
      const accounts = await db.select().from(schema.account);
      expect(accounts).toHaveLength(1);
      expect(accounts[0].idToken).toBeNull();
      expect(accounts[0].accessToken).toBeTruthy();
      expect(accounts[0].accessToken).not.toContain("readable");
    }
  });
  it("removes expired sign-ins, anyone's, at the next sign-in", async () => {
    const expired = await signIn("expired@example.test");
    await db.execute(
      sql`update session set expires_at = now() - interval '1 minute'
          where user_id = (select id from "user" where email = 'expired@example.test')`,
    );
    await signIn("next@example.test");
    const { rows } = await db.execute(
      sql`select 1 from session where expires_at < now()`,
    );
    expect(rows).toEqual([]);
    expect((await list(expired)).status).toBe(401);
    expect((await list(ana)).status).toBe(200);
  });
});

describe("account trips", () => {
  it("returns what was saved, and keeps it private from caches", async () => {
    const response = await read(ana, id);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const { versions, ...trip } = await response.json();
    expect(trip).toMatchObject({ ...stored, id, rev: 1 });
    expect(versions).toEqual([]);
  });
  it("never stores Google's place details, even when they are sent", async () => {
    const [day] = stored.days;
    const entries = [{ ...day.entries[0], place: PLACE, name: PLACE.name }];
    const other = crypto.randomUUID();
    await create(ana, other, { ...stored, days: [{ ...day, entries }] });
    const rows = await db.select().from(schema.trip);
    const text = JSON.stringify(rows);
    expect(text).toContain(PLACE.id);
    for (const detail of [PLACE.name, PLACE.address!, PLACE.blurb])
      expect(text).not.toContain(detail);
  });
  it("stores a position PostGIS can measure from", async () => {
    const { rows } = await db.execute(
      sql`select ST_Distance(position, 'SRID=4326;POINT(151.2093 -34.8688)'::geography) as metres from trip where id = ${id}`,
    );
    expect(Number(rows[0].metres) / 1000).toBeCloseTo(110.9, 0);
  });
  it("hides one person's trips from another", async () => {
    expect(await (await list(ben)).json()).toEqual([]);
    const attempts = [
      read(ben, id),
      update(ben, id, { rev: 1, trip: named("Stolen") }),
      restore(ben, id, { rev: 1, versionRev: 1 }),
      remove(ben, id),
    ];
    for (const response of await Promise.all(attempts))
      expect(response.status).toBe(404);
    expect((await (await read(ana, id)).json()).name).toBe(stored.name);
  });
  it("lets only one of two edits from the same revision win", async () => {
    const statuses = (
      await Promise.all([
        update(ana, id, { rev: 1, trip: named("First") }),
        update(ana, id, { rev: 1, trip: named("Second") }),
      ])
    ).map(({ status }) => status);
    expect(statuses.sort()).toEqual([200, 409]);
    expect((await (await read(ana, id)).json()).rev).toBe(2);
  });
  it("can clear a budget", async () => {
    await update(ana, id, { rev: 1, trip: { ...stored, budget: undefined } });
    const trip = await (await read(ana, id)).json();
    expect(trip.budget).toBeUndefined();
  });
  it("keeps the replaced days, and can restore them", async () => {
    await update(ana, id, {
      rev: 1,
      trip: withoutStops,
      versionLabel: "Before 1 accepted change",
    });
    expect((await restore(ana, id, { rev: 2, versionRev: 1 })).status).toBe(
      200,
    );
    const { versions, ...trip } = await (await read(ana, id)).json();
    expect(trip).toMatchObject({ rev: 3, days: stored.days });
    expect(versions).toMatchObject([
      { rev: 2, label: "Before restoring an earlier plan" },
      { rev: 1, label: "Before 1 accepted change" },
    ]);
  });
  it("changes nothing when a restore fails", async () => {
    expect((await restore(ana, id, { rev: 1, versionRev: 9 })).status).toBe(
      404,
    );
    const { versions, ...trip } = await (await read(ana, id)).json();
    expect([trip.rev, versions]).toEqual([1, []]);
  });
  it("keeps the 50 latest versions", async () => {
    for (let rev = 1; rev <= 52; rev++)
      await update(ana, id, { rev, trip: stored, versionLabel: `v${rev}` });
    const { versions } = await (await read(ana, id)).json();
    expect(versions).toHaveLength(50);
    expect(versions.at(-1).rev).toBe(3);
  });
  it("deletes a trip with its versions", async () => {
    await update(ana, id, { rev: 1, trip: stored, versionLabel: "v" });
    expect((await remove(ana, id)).status).toBe(200);
    expect((await read(ana, id)).status).toBe(404);
    const { rows } = await db.execute(
      sql`select 1 from trip_version where trip_id = ${id}`,
    );
    expect(rows).toEqual([]);
  });
  it("treats a repeated create as done, and changes nothing", async () => {
    expect((await create(ana, id, named("Again"))).status).toBe(200);
    expect((await (await read(ana, id)).json()).name).toBe(stored.name);
    expect(await (await list(ana)).json()).toSatisfy(
      (trips: { id: string }[]) =>
        trips.filter((trip) => trip.id === id).length === 1,
    );
  });
  it("won't create a trip under somebody else's id", async () => {
    expect((await create(ben, id)).status).toBe(409);
    expect((await read(ben, id)).status).toBe(404);
  });
  it("brings a trip's earlier versions along, and can restore them", async () => {
    const moved = crypto.randomUUID();
    const versions = [
      {
        rev: 2,
        label: "Old",
        at: "2027-01-01T00:00:00.000Z",
        days: stored.days,
      },
    ];
    await create(ana, moved, withoutStops, { rev: 5, versions });
    await restore(ana, moved, { rev: 5, versionRev: 2 });
    expect(await (await read(ana, moved)).json()).toMatchObject({
      rev: 6,
      days: stored.days,
      versions: [{ rev: 5 }, { rev: 2, label: "Old", at: versions[0].at }],
    });
  });
  it("refuses versions newer than the trip", async () => {
    const versions = [
      { rev: 9, label: "?", at: "2027-01-01T00:00:00.000Z", days: stored.days },
    ];
    const response = await create(ana, crypto.randomUUID(), stored, {
      versions,
    });
    expect(response.status).toBe(400);
  });
  it.each([
    ["an impossible date", { days: [{ date: "2027-02-31", entries: [] }] }],
    ["no days", { days: [] }],
    ["too many people", { travellers: 21 }],
    ["a position off the globe", { location: { ...stored.location, lat: 91 } }],
  ])("refuses a trip with %s", async (_problem, change) => {
    const response = await create(ana, crypto.randomUUID(), {
      ...stored,
      ...change,
    });
    expect(response.status).toBe(400);
  });
  it("refuses form posts, which other sites could send", async () => {
    const form = new NextRequest(`${ORIGIN}/api/trips`, {
      method: "POST",
      headers: { cookie: ana, "content-type": "text/plain" },
      body: JSON.stringify({
        id: crypto.randomUUID(),
        rev: 1,
        trip: stored,
        versions: [],
      }),
    });
    expect((await tripsRoute.POST(form, NO_PARAMS)).status).toBe(415);
  });
});

describe("sharing a trip", () => {
  const share = async (cookie: string | undefined, id: string, on: boolean) => {
    const response = await shareRoute.PUT(
      request(`/api/trips/${id}/share`, {
        method: "PUT",
        body: { on },
        cookie,
      }),
      withParams({ id }),
    );
    return { status: response.status, token: (await response.json()).token };
  };
  const view = (token: string) =>
    sharedRoute.GET(request(`/api/shared/${token}`), withParams({ token }));

  it("shows strangers the plan, and nothing private", async () => {
    const id = crypto.randomUUID();
    const [day] = stored.days;
    await create(ana, id, {
      ...stored,
      wheelchair: true,
      planNotes: ["PRIVATE plan"],
      days: [
        {
          ...day,
          entries: [
            {
              ...day.entries[0],
              notes: "PRIVATE",
              booking: "PRIVATE",
              done: true,
            },
          ],
        },
      ],
    });
    const { token } = await share(ana, id, true);
    const response = await view(token);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const { id: entryId, placeId, vibe, start, dur } = day.entries[0];
    expect(await response.json()).toEqual({
      name: stored.name,
      location: { ...stored.location },
      radius: stored.radius,
      days: [
        {
          date: day.date,
          entries: [{ id: entryId, placeId, vibe, start, dur }],
        },
      ],
    });
  });
  it("keeps one link while it is on, and ends it for good when turned off", async () => {
    const id = crypto.randomUUID();
    await create(ana, id);
    const { token } = await share(ana, id, true);
    expect(token).toMatch(/^[\w-]{43}$/);
    expect((await share(ana, id, true)).token).toBe(token);
    expect((await share(ana, id, false)).token).toBeNull();
    expect((await view(token)).status).toBe(404);
    const next = (await share(ana, id, true)).token;
    expect(next).not.toBe(token);
    await remove(ana, id);
    expect((await view(next)).status).toBe(404);
  });
  it("is up to the owner only", async () => {
    const id = crypto.randomUUID();
    await create(ana, id);
    expect((await share(ben, id, true)).status).toBe(404);
    expect((await share(undefined, id, true)).status).toBe(401);
    const response = await shareRoute.GET(
      request(`/api/trips/${id}/share`, { cookie: ben }),
      withParams({ id }),
    );
    expect(response.status).toBe(404);
    expect((await view(id)).status).toBe(404);
  });
});

describe("deleting an account", () => {
  const deleteAccount = (cookie?: string) =>
    authRoute.POST(
      request("/api/auth/delete-user", { method: "POST", body: {}, cookie }),
    );
  const rowsAbout = async (email: string) => {
    const { rows } = await db.execute(
      sql`select u.id from "user" u where u.email = ${email}
          union all select v.id from verification v where v.value ilike ${`%"${email}"%`}`,
    );
    return rows.length;
  };

  it("removes everything of theirs, and nobody else's", async () => {
    const email = "leaving@example.test";
    const leaving = await signIn(email);
    const otherDevice = await signIn(email);
    const trip = crypto.randomUUID();
    await create(leaving, trip);
    await update(leaving, trip, { rev: 1, trip: stored, versionLabel: "v" });
    await savedPlaceRoute.PUT(
      request(`/api/saved/${PLACE.id}`, {
        method: "PUT",
        body: { vibe: "nature", where: "Sydney" },
        cookie: leaving,
      }),
      withParams({ placeId: PLACE.id }),
    );
    await answer(leaving, true);
    const unusedLink = await requestLink("Leaving@Example.test");
    const longerAddress = await requestLink(`not-${email}`);

    const response = await deleteAccount(leaving);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(
      /session_token=;.*Max-Age=0/,
    );

    expect(await rowsAbout(email)).toBe(0);
    const { rows } = await db.execute(sql`
      select user_id from trip where id = ${trip}
      union all select trip_id::text from trip_version where trip_id = ${trip}
      union all select user_id from saved_place
      union all select user_id from place_feedback
      union all select user_id from session where user_id not in (select id from "user")
      union all select user_id from account where user_id not in (select id from "user")`);
    expect(rows).toEqual([]);
    expect((await list(otherDevice)).status).toBe(401);
    expect(cookieFrom(await authRoute.GET(request(unusedLink)))).not.toContain(
      "session_token",
    );
    expect(cookieFrom(await authRoute.GET(request(longerAddress)))).toContain(
      "session_token",
    );
    expect((await read(ana, id)).status).toBe(200);
  });
  it("needs a session, and one from the last day", async () => {
    expect((await deleteAccount()).status).toBe(401);
    const email = "stale@example.test";
    const stale = await signIn(email);
    await db.execute(
      sql`update session set created_at = now() - interval '25 hours'
          where user_id = (select id from "user" where email = ${email})`,
    );
    reportError.mockClear();
    const response = await deleteAccount(stale);
    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("SESSION_EXPIRED");
    expect(reportError).not.toHaveBeenCalled();
    expect(await rowsAbout(email)).toBe(1);
  });
  it("removes nothing when it fails part-way", async () => {
    const email = "unlucky@example.test";
    const unlucky = await signIn(email);
    await db.execute(sql`
      create function refuse() returns trigger language plpgsql as $$ begin raise 'refused'; end $$`);
    await db.execute(
      sql`create trigger refuse before delete on "user" for each row execute function refuse()`,
    );
    reportError.mockClear();
    expect((await deleteAccount(unlucky)).status).toBe(500);
    expect(reportError).toHaveBeenCalledOnce();
    await db.execute(sql`drop trigger refuse on "user"`);
    expect((await list(unlucky)).status).toBe(200);
  });
});

describe("account saved places", () => {
  it("saves once, lists only the owner's, and removes", async () => {
    const call = (method: "PUT" | "DELETE", cookie: string) =>
      savedPlaceRoute[method](
        request(`/api/saved/${PLACE.id}`, {
          method,
          body: { vibe: "nature", where: "Sydney" },
          cookie,
        }),
        withParams({ placeId: PLACE.id }),
      );
    const saved = async (cookie: string) =>
      (
        await savedRoute.GET(request("/api/saved", { cookie }), NO_PARAMS)
      ).json();

    await call("PUT", ana);
    expect((await call("PUT", ana)).status).toBe(200);
    expect(await saved(ana)).toEqual([
      { placeId: PLACE.id, vibe: "nature", where: "Sydney" },
    ]);
    await call("DELETE", ben);
    expect(await saved(ben)).toEqual([]);
    expect(await saved(ana)).toHaveLength(1);
    await call("DELETE", ana);
    expect(await saved(ana)).toEqual([]);
  });
});

describe("account feedback", () => {
  const feedback = async (cookie?: string) =>
    (
      await feedbackRoute.GET(request("/api/feedback", { cookie }), NO_PARAMS)
    ).json();

  it("keeps the latest answer, for its owner only", async () => {
    await answer(ana, true);
    expect((await answer(ana, false)).status).toBe(200);
    expect(await feedback(ana)).toEqual([
      { placeId: PLACE.id, vibe: "nature", liked: false },
    ]);
    expect(await feedback(ben)).toEqual([]);

    const remove = (cookie: string) =>
      placeFeedbackRoute.DELETE(
        request(`/api/feedback/${PLACE.id}`, { method: "DELETE", cookie }),
        withParams({ placeId: PLACE.id }),
      );
    await remove(ben);
    expect(await feedback(ana)).toHaveLength(1);
    await remove(ana);
    expect(await feedback(ana)).toEqual([]);
  });
  it("forgets one traveller's answers at once", async () => {
    await answer(ana, true);
    await answer(ben, true);
    await feedbackRoute.DELETE(
      request("/api/feedback", { method: "DELETE", cookie: ana }),
      NO_PARAMS,
    );
    expect(await feedback(ana)).toEqual([]);
    expect(await feedback(ben)).toHaveLength(1);
  });
  it("refuses strangers and answers that make no sense", async () => {
    expect((await answer("", true)).status).toBe(401);
    expect((await answer(ana, "yes")).status).toBe(400);
  });
});

describe("the health check", () => {
  const health = () => getHealth(request("/api/health"));

  it("fails when the accounts database doesn't answer", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://test");
    expect((await health()).status).toBe(200);
    vi.spyOn(db, "execute").mockRejectedValueOnce(new Error("down"));
    expect((await health()).status).toBe(500);
  });
  it("needs no database when accounts aren't set up", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const execute = vi.spyOn(db, "execute");
    expect((await health()).status).toBe(200);
    expect(execute).not.toHaveBeenCalled();
    execute.mockRestore();
  });
});

it("turns row-level security on for every table", async () => {
  const { rows } = await db.execute(
    sql`select relname from pg_class join pg_namespace n on n.oid = relnamespace
        where nspname = 'public' and relkind = 'r' and not relrowsecurity and relname <> 'spatial_ref_sys'`,
  );
  expect(rows).toEqual([]);
});
