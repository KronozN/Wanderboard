import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/disruptions/route";
import type { Disruption } from "@/lib/disruption";
import { disruptionsOn } from "@/lib/engine/disruptions";
import { officialPages, parkAlertsFor } from "@/lib/officialAlerts";
import { readMessage } from "@/lib/providers/protobuf";
import type { Location } from "@/lib/types";

const report = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/report", () => ({
  reportError: vi.fn(),
  reportProviderFailure: report,
}));

/** Writes a message from [field, value] pairs, as the operators do. */
type Field = [number, number | string | Uint8Array];
function varint(value: number): number[] {
  return value < 128
    ? [value]
    : [(value % 128) + 128, ...varint(Math.floor(value / 128))];
}
const message = (...fields: Field[]) =>
  Uint8Array.from(
    fields.flatMap(([field, value]) => {
      if (typeof value === "number")
        return [...varint(field * 8), ...varint(value)];
      const bytes =
        typeof value === "string" ? new TextEncoder().encode(value) : value;
      return [...varint(field * 8 + 2), ...varint(bytes.length), ...bytes];
    }),
  );
const text = (...items: [string, string?][]) =>
  message(
    ...items.map(([value, language]): Field => [
      1,
      message([1, value], ...(language ? [[2, language] as Field] : [])),
    ]),
  );
const seconds = (iso: string) => Date.parse(iso) / 1000;
const now = () => Math.floor(Date.now() / 1000);

const line = (id: string): Field => [5, message([2, id])];
const stop = (id: string): Field => [5, message([5, id])];
const titled = (title: string): Field => [10, text([title, "en"])];
const feed = (alerts: Field[][], timestamp = now()) =>
  message(
    [1, message([1, "2.0"], [3, timestamp])],
    ...alerts.map((alert, i): Field => [
      2,
      message([1, `alert-${i}`], [5, message(...alert)]),
    ]),
  );

const BRISBANE = { lat: -27.47, lng: 153.02 };
const MELBOURNE = { lat: -37.81, lng: 144.96 };
const fetchMock = vi.fn<typeof fetch>();
const answer = (bytes: Uint8Array) => new Response(bytes as BodyInit);
const search = async ({ lat, lng }: { lat: number; lng: number }) =>
  (
    await GET(
      new NextRequest(`http://localhost/api/disruptions?lat=${lat}&lng=${lng}`),
    )
  ).json();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  report.mockClear();
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("reading alerts", () => {
  it("keeps what a traveller needs, and finds lines whatever their timetable number", async () => {
    fetchMock.mockResolvedValue(
      answer(
        feed([
          [
            titled("Track work"),
            [
              11,
              text(["<b>html</b>", "en/html"], ["Buses replace trains", "en"]),
            ],
            [8, text(["https://translink.com.au/x"])],
            [
              1,
              message(
                [1, seconds("2027-01-02T00:00:00Z")],
                [2, seconds("2027-01-04T00:00:00Z")],
              ),
            ],
            line("BDVL-99"),
            stop("place_albsta"),
          ],
        ]),
      ),
    );
    const { disruptions, sources, warnings } = await search(BRISBANE);
    expect(disruptions).toEqual([
      {
        id: "alert-0",
        title: "Track work",
        text: "Buses replace trains",
        url: "https://translink.com.au/x",
        periods: [
          { from: "2027-01-02T00:00:00.000Z", to: "2027-01-04T00:00:00.000Z" },
        ],
        isAccessOnly: false,
        affects: [
          { line: ["BDVL", "Airport - Varsity Lakes"] },
          { stop: { lat: expect.any(Number), lng: expect.any(Number) } },
        ],
      },
    ]);
    expect(sources[0].credit).toContain("CC BY 4.0");
    expect(warnings).toEqual([]);
  });
  it("leaves out extra services, single trips, and links that aren't web pages", async () => {
    fetchMock.mockResolvedValue(
      answer(
        feed([
          [titled("More buses"), [7, 5], line("19-4")],
          [
            titled("One late bus"),
            [5, message([2, "19-4"], [4, message([1, "trip"])])],
          ],
          [titled("Kept"), [8, text(["javascript:alert(1)"])], line("19-4")],
        ]),
      ),
    );
    const { disruptions } = await search(BRISBANE);
    expect(disruptions).toHaveLength(1);
    expect(disruptions[0]).toMatchObject({ title: "Kept", periods: [] });
    expect(disruptions[0].url).toBeUndefined();
  });
  it("reports lines it doesn't know, so the index gets updated", async () => {
    fetchMock.mockResolvedValue(
      answer(feed([[titled("New line"), line("NEW-1")]])),
    );
    expect((await search(BRISBANE)).disruptions).toEqual([]);
    expect(report.mock.calls[0][1]).toBe("unknown lines");
  });
  it.each([
    ["has stopped updating", () => answer(feed([], now() - 2 * 3600))],
    ["is damaged", () => answer(feed([[titled("x")]]).slice(0, -3))],
    ["isn't a feed", () => new Response("<html>")],
    ["fails", () => new Response("", { status: 500 })],
  ])("doesn't claim to have checked when the feed %s", async (_what, reply) => {
    fetchMock.mockResolvedValue(reply());
    const { sources, warnings } = await search(BRISBANE);
    expect(sources).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(report).toHaveBeenCalled();
  });
  it("asks nobody where there is no source", async () => {
    vi.stubEnv("TRANSPORT_VIC_API_KEY", "");
    for (const place of [{ lat: -33.87, lng: 151.2 }, MELBOURNE])
      expect(await search(place)).toEqual({
        disruptions: [],
        sources: [],
        warnings: [],
      });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("shows Melbourne's trams when the train feed is down, and says so", async () => {
    vi.stubEnv("TRANSPORT_VIC_API_KEY", "vic-key");
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/tram/")
        ? answer(feed([[titled("Tram 109"), line("aus:vic:vic-03-109:")]]))
        : new Response("", { status: 503 }),
    );
    const { disruptions, sources, warnings } = await search(MELBOURNE);
    expect(disruptions[0].affects[0].line).toContain("109");
    expect([sources.length, warnings.length]).toEqual([1, 1]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(init?.headers).toMatchObject({ KeyID: "vic-key" });
    expect(String(url)).not.toContain("vic-key");
  });
  it("reads numbers beyond 32 bits", () =>
    expect(readMessage(message([1, 2 ** 40 + 5])).get(1)).toEqual([
      2 ** 40 + 5,
    ]));
});

describe("which disruptions matter", () => {
  const STATION = { lat: -27.4, lng: 153.05 };
  const alert = (extra: Partial<Disruption>): Disruption => ({
    id: "a",
    title: "a",
    text: "",
    periods: [],
    isAccessOnly: false,
    affects: [{}],
    ...extra,
  });
  const journey = {
    rides: [{ line: ["T1", "North Shore Line"], stops: [STATION] }],
    departure: "2027-01-10T10:00:00Z",
    minutes: 30,
    wheelchair: false,
  };
  const isShown = (extra: Partial<Disruption>, change = {}) =>
    disruptionsOn({ ...journey, ...change }, [alert(extra)]).length > 0;
  const near = { ...STATION, lat: STATION.lat + 0.001 };
  const away = { ...STATION, lat: STATION.lat + 0.01 };

  it.each<[string, boolean, Disruption["affects"]]>([
    ["the whole network", true, [{}]],
    ["the line, by either name", true, [{ line: ["north shore"] }]],
    ["another line", false, [{ line: ["T10"] }]],
    ["a stop the traveller uses", true, [{ stop: near }]],
    ["a stop further on", false, [{ stop: away }]],
    ["the line, but at another stop", false, [{ line: ["T1"], stop: away }]],
    ["any one of several", true, [{ stop: away }, { line: ["T1"] }]],
  ])("about %s: %s", (_what, expected, affects) =>
    expect(isShown({ affects })).toBe(expected),
  );
  it.each<[string, boolean, Disruption["periods"]]>([
    [
      "during the ride",
      true,
      [{ from: "2027-01-10T10:10:00Z", to: "2027-01-10T10:20:00Z" }],
    ],
    ["ended the day before", false, [{ to: "2027-01-09T10:00:00Z" }]],
    ["starts that night", false, [{ from: "2027-01-10T20:00:00Z" }]],
    ["has no end", true, [{ from: "2026-01-01T00:00:00Z" }]],
    [
      "is on again that day",
      true,
      [{ to: "2027-01-01T00:00:00Z" }, { from: "2027-01-10T00:00:00Z" }],
    ],
  ])("one that %s: %s", (_what, expected, periods) =>
    expect(isShown({ periods })).toBe(expected),
  );
  it("tells about broken lifts only on wheelchair trips", () => {
    expect(isShown({ isAccessOnly: true })).toBe(false);
    expect(isShown({ isAccessOnly: true }, { wheelchair: true })).toBe(true);
  });
  it("never matches lines without names", () =>
    expect(
      isShown(
        { affects: [{ line: ["Line", ""] }] },
        { rides: [{ line: ["", "-"], stops: [] }] },
      ),
    ).toBe(false));
});

it("links to the state's own pages for what isn't checked", () => {
  const at = (label: string, country = "Australia"): Location => ({
    id: "",
    label,
    country,
    lat: 0,
    lng: 0,
  });
  const sydney = at("Sydney, New South Wales, Australia");
  expect(officialPages(sydney).transport).toContain("transportnsw.info");
  expect(parkAlertsFor("nature", sydney)).toContain("nationalparks.nsw");
  expect(parkAlertsFor("food", sydney)).toBeUndefined();
  expect(officialPages(at("Victoria, Canada", "Canada"))).toEqual({});
  expect(officialPages(at("Perth, Western Australia, Australia"))).toEqual({});
});
