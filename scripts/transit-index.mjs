// Rebuilds data/transit/: the names of lines, and the positions of stations and tram stops, by the ids that
// transport alerts use. Run `pnpm data:transit` every few months, or when Sentry reports unknown lines.
// It downloads about 350 MB to a temporary folder. Needs `curl` and `unzip`.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TRANSLINK = "https://gtfsrt.api.translink.com.au/GTFS";
const VICTORIA =
  "https://opendata.transport.vic.gov.au/dataset/3f4e292e-7f8a-4ffe-831f-1953be0fe448/resource/8af7737c-5c9e-4022-aa98-911aa04370a7/download/gtfs.zip";

/** `folders` are timetables inside the timetable. */
const NETWORKS = [
  { file: "south-east-queensland", url: `${TRANSLINK}/SEQ_GTFS.zip` },
  { file: "cairns", url: `${TRANSLINK}/CNS_GTFS.zip` },
  { file: "melbourne", url: VICTORIA, folders: ["2", "3"] }, // trains and trams
];
const TRAM = "0";
const MAX_BYTES = 200_000_000;

/** Rows of a CSV file as objects. Quoted fields may hold commas, line breaks and doubled quotes. */
function parseCsv(text) {
  const rows = [[]];
  const cell = /("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/gy;
  for (let match; (match = cell.exec(text));) {
    const [whole, value, end] = match;
    rows
      .at(-1)
      .push(
        value.startsWith('"')
          ? value.slice(1, -1).replaceAll('""', '"')
          : value,
      );
    if (!whole || end === "") break;
    if (end !== ",") rows.push([]);
  }
  const [header, ...body] = rows;
  return body
    .filter((row) => row.length === header.length)
    .map((row) => Object.fromEntries(header.map((name, i) => [name, row[i]])));
}

const readTable = (zip, name) =>
  parseCsv(
    execFileSync("unzip", ["-p", zip, name], { maxBuffer: MAX_BYTES })
      .toString()
      .replace(/^\uFEFF/, ""),
  );

/** Translink adds a timetable number to its line ids, such as "500-16", and changes it with each timetable. */
const stableId = (id) => id.replace(/-\d+$/, "");

function indexOf(zip) {
  const routes = readTable(zip, "routes.txt");
  const isTram = routes.every((route) => route.route_type === TRAM);
  const isTranslink = routes.some((route) => /-\d+$/.test(route.route_id));
  const lines = routes.map((route) => [
    isTranslink ? stableId(route.route_id) : route.route_id,
    [route.route_short_name, route.route_long_name].filter(
      (name) => name && name !== "Replacement Bus",
    ),
  ]);
  // Ordinary bus stops are left out: there are thousands, and their alerts are about moves of a few metres.
  const stops = readTable(zip, "stops.txt")
    .filter(
      (stop) => isTram || stop.location_type === "1" || stop.parent_station,
    )
    .map((stop) => [
      stop.stop_id,
      [stop.stop_lat, stop.stop_lon].map((value) => +(+value).toFixed(4)),
    ]);
  return { lines, stops };
}

const folder = mkdtempSync(join(tmpdir(), "transit-"));
try {
  for (const { file, url, folders } of NETWORKS) {
    const zip = join(folder, `${file}.zip`);
    execFileSync("curl", ["-sSfL", "-o", zip, url]);
    const parts = folders?.map((name) => {
      execFileSync("unzip", ["-qo", zip, `${name}/*`, "-d", folder]);
      return join(folder, name, "google_transit.zip");
    }) ?? [zip];
    const indexes = parts.map(indexOf);
    const merged = {
      lines: Object.fromEntries(indexes.flatMap(({ lines }) => lines)),
      stops: Object.fromEntries(indexes.flatMap(({ stops }) => stops)),
    };
    writeFileSync(`data/transit/${file}.json`, `${JSON.stringify(merged)}\n`);
    console.log(
      `${file}: ${Object.keys(merged.lines).length} lines, ${Object.keys(merged.stops).length} stops`,
    );
  }
} finally {
  rmSync(folder, { recursive: true });
}
