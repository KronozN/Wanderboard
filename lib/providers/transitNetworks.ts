import cairns from "@/data/transit/cairns.json";
import melbourne from "@/data/transit/melbourne.json";
import southEastQueensland from "@/data/transit/south-east-queensland.json";
import type { DisruptionSource } from "../disruption";
import type { Coordinates } from "../geo";

export interface TransitIndex {
  /** The names of each line, by its id. */
  lines: Record<string, string[]>;
  /** Latitude and longitude, by id. Ordinary bus stops are left out. */
  stops: Record<string, number[]>;
}

export interface TransitNetwork extends DisruptionSource {
  name: string;
  area: { north: number; south: number; west: number; east: number };
  /** GTFS Realtime service alerts. */
  feeds: string[];
  headers?: () => Record<string, string>;
  /** The setting that holds its key. Without one there, the network isn't checked. */
  keySetting?: string;
  index: TransitIndex;
  /** Turns the feed's line ids into those of the index. */
  lineId?: (id: string) => string;
}

const TRANSLINK = "https://gtfsrt.api.translink.com.au/api/realtime";
const VICTORIA =
  "https://api.opendata.transport.vic.gov.au/opendata/public-transport/gtfs/realtime/v1";
const VICTORIA_KEY = "TRANSPORT_VIC_API_KEY";

const translink = {
  name: "Translink",
  credit: "© State of Queensland (Translink), CC BY 4.0",
  url: "https://translink.com.au/service-updates",
  // "500-16" is line 500 in timetable 16.
  lineId: (id: string) => id.replace(/-\d+$/, ""),
};

/** Add a network here, and its timetable in scripts/transit-index.mjs. */
export const transitNetworks: TransitNetwork[] = [
  {
    ...translink,
    covers: "public transport in South East Queensland",
    area: { north: -25.9, south: -28.3, west: 151.8, east: 153.7 },
    feeds: [`${TRANSLINK}/SEQ/alerts`],
    index: southEastQueensland,
  },
  {
    ...translink,
    covers: "buses in Cairns",
    area: { north: -16.6, south: -17.2, west: 145.5, east: 146 },
    feeds: [`${TRANSLINK}/CNS/alerts`],
    index: cairns,
  },
  {
    name: "Transport Victoria",
    covers: "trains and trams in Melbourne, but not buses",
    credit: "© State of Victoria (Transport Victoria), CC BY 4.0",
    url: "https://transport.vic.gov.au/disruptions",
    area: { north: -37.4, south: -38.5, west: 144.4, east: 145.8 },
    feeds: [
      `${VICTORIA}/metro/service-alerts`,
      `${VICTORIA}/tram/service-alerts`,
    ],
    keySetting: VICTORIA_KEY,
    headers: () => {
      const key = process.env[VICTORIA_KEY] ?? "";
      // Its website and its specification name different headers.
      return { KeyID: key, "Ocp-Apim-Subscription-Key": key };
    },
    index: melbourne,
  },
];

export const networkAt = ({ lat, lng }: Coordinates) =>
  transitNetworks.find(
    ({ area, keySetting }) =>
      lat <= area.north &&
      lat >= area.south &&
      lng >= area.west &&
      lng <= area.east &&
      (!keySetting || !!process.env[keySetting]),
  );
