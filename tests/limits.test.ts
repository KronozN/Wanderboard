import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createCircuitBreaker } from "@/lib/circuitBreaker";
import * as schema from "@/lib/server/schema";

const db = drizzle(new PGlite({ extensions: { postgis } }), { schema });
const getDb = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/db", () => ({ getDb }));
const report = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/report", () => ({ reportProviderFailure: report }));

const SEARCH = "Google Places search";
const LIMIT = "GOOGLE_PLACES_SEARCH_DAILY_LIMIT";
const NOON = Date.parse("2027-03-01T12:00:00Z");

/** A new server process, which remembers nothing. */
async function newProcess() {
  vi.resetModules();
  const [{ takeFromQuota }, { requestJson }] = await Promise.all([
    import("@/lib/server/quota"),
    import("@/lib/providers/request"),
  ]);
  /** How many of `count` requests made together are allowed. */
  const allowed = async (count: number, service = SEARCH) =>
    (
      await Promise.allSettled(
        Array.from({ length: count }, () => takeFromQuota(service)),
      )
    ).filter(({ status }) => status === "fulfilled").length;
  return { allowed, requestJson };
}

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  await db.delete(schema.providerUsage);
  getDb.mockReset().mockReturnValue(db);
  report.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: NOON });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("daily limits", () => {
  it("are shared by every server process, and start again the next day", async () => {
    vi.stubEnv("DATABASE_URL", "x");
    vi.stubEnv(LIMIT, "10");
    const [one, two] = [await newProcess(), await newProcess()];
    expect(await Promise.all([one.allowed(6), two.allowed(6)])).toEqual(
      expect.arrayContaining([6, 4]),
    );
    expect(await one.allowed(1)).toBe(0);
    expect(report).toHaveBeenCalledWith(SEARCH, "daily limit used up");
    vi.setSystemTime(NOON + 24 * 60 * 60 * 1000);
    expect(await one.allowed(3)).toBe(3);
  });
  it("count requests made together in one query", async () => {
    vi.stubEnv("DATABASE_URL", "x");
    await (await newProcess()).allowed(30);
    expect(getDb).toHaveBeenCalledOnce();
    expect(await db.select().from(schema.providerUsage)).toEqual([
      { service: SEARCH, day: "2027-03-01", used: 30 },
    ]);
  });
  it("still hold in each process without a database, or when it fails", async () => {
    vi.stubEnv(LIMIT, "5");
    vi.stubEnv("DATABASE_URL", "");
    expect(await (await newProcess()).allowed(8)).toBe(5);
    expect(getDb).not.toHaveBeenCalled();

    vi.stubEnv("DATABASE_URL", "x");
    getDb.mockImplementation(() => {
      throw new Error("down");
    });
    expect(await (await newProcess()).allowed(8)).toBe(5);
    expect(report).toHaveBeenCalledWith(
      "Daily limits",
      "not shared between servers",
      "down",
    );
  });
  it.each([
    ["0", 0],
    ["", 200],
    ["lots", 200],
    ["-1", 200],
  ])("set to %j allow %i", async (setting, expected) => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv(LIMIT, setting);
    expect(await (await newProcess()).allowed(201)).toBe(expected);
  });
  it("don't hold up free services", async () => {
    vi.stubEnv("DATABASE_URL", "x");
    expect(await (await newProcess()).allowed(3, "The weather service")).toBe(
      3,
    );
    expect(getDb).not.toHaveBeenCalled();
  });
  it("stop the request before it is billed", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv(LIMIT, "1");
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    const { requestJson } = await newProcess();
    await requestJson(SEARCH, "https://x");
    await expect(requestJson(SEARCH, "https://x")).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining("Try again tomorrow"),
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("the circuit breaker", () => {
  it("opens after 5 failures in a row, then lets one request in 30 seconds through", () => {
    let time = 0;
    const breaker = createCircuitBreaker(() => time);
    for (let i = 0; i < 4; i++) breaker.failed();
    breaker.succeeded();
    for (let i = 0; i < 4; i++) breaker.failed();
    expect(breaker.isOpen()).toBe(false);
    breaker.failed();
    expect(breaker.isOpen()).toBe(true);
    time = 30_000;
    expect([breaker.isOpen(), breaker.isOpen()]).toEqual([false, true]);
    breaker.failed();
    time = 59_999;
    expect(breaker.isOpen()).toBe(true);
    time = 60_000;
    expect(breaker.isOpen()).toBe(false);
    breaker.succeeded();
    expect(breaker.isOpen()).toBe(false);
  });

  /** Asks six times, and returns how many requests reached the provider. */
  async function reached(answer: () => Promise<Response>, init?: RequestInit) {
    const fetchMock = vi.fn(answer);
    vi.stubGlobal("fetch", fetchMock);
    const { requestJson } = await newProcess();
    const ask = () => requestJson("Any service", "https://x", init);
    for (let i = 0; i < 6; i++) await ask().catch(() => {});
    return { count: fetchMock.mock.calls.length, ask };
  }
  it.each<[string, number, () => Promise<Response>]>([
    ["errors", 5, async () => new Response("", { status: 500 })],
    [
      "refuses for asking too much",
      5,
      async () => new Response("", { status: 429 }),
    ],
    ["can't be reached", 5, () => Promise.reject(new TypeError("failed"))],
    ["sends nonsense", 5, async () => new Response("<html>")],
    [
      "only rejects this request",
      6,
      async () => new Response("", { status: 400 }),
    ],
  ])(
    "when the provider %s, sends %i of 6 requests",
    async (_what, count, answer) =>
      expect((await reached(answer)).count).toBe(count),
  );
  it("still finds saved answers, without mistaking them for a recovery", async () => {
    const outage = async () => new Response("", { status: 500 });
    const { ask } = await reached(outage, { next: { revalidate: 60 } });
    const answer = (minutesOld: number) =>
      vi.fn(
        async () =>
          new Response('{"saved":true}', {
            headers: {
              date: new Date(NOON - minutesOld * 60_000).toUTCString(),
            },
          }),
      );
    vi.stubGlobal("fetch", answer(20));
    expect((await ask()).body).toEqual({ saved: true });
    vi.stubGlobal("fetch", vi.fn(outage));
    await expect(ask()).rejects.toThrow("isn't answering right now");
    vi.stubGlobal("fetch", answer(0));
    await ask();
    vi.stubGlobal("fetch", vi.fn(outage));
    await expect(ask()).rejects.toThrow("returned an error (500)");
  });
});
