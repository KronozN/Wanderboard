import { dayColor } from "@/lib/dayColor";
import type { Coordinates } from "@/lib/geo";
import type { Entry, TripDay } from "@/lib/types";

const WIDTH = 320;
const HEIGHT = 260;
const PADDING = 24;
const INNER_WIDTH = WIDTH - 2 * PADDING;
const INNER_HEIGHT = HEIGHT - 2 * PADDING;
const INK = "#282722";
/** Stops one place, or several at the same spot, from scaling to infinity. */
const MIN_SPAN = 1e-6;
const MAX_SCALE = 1e5;

type Point = [x: number, y: number];

/** Fits every point into the sketch, keeping proportions. Expects at least one point. */
function createProjection(points: Coordinates[]) {
  // A degree of longitude shrinks towards the poles.
  const lngScale = Math.cos((points[0].lat * Math.PI) / 180);
  const xs = points.map((point) => point.lng * lngScale);
  const ys = points.map((point) => -point.lat);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const spanX = Math.max(...xs) - left;
  const spanY = Math.max(...ys) - top;
  const scale = Math.min(
    INNER_WIDTH / (spanX || MIN_SPAN),
    INNER_HEIGHT / (spanY || MIN_SPAN),
    MAX_SCALE,
  );
  const offsetX = PADDING + (INNER_WIDTH - spanX * scale) / 2;
  const offsetY = PADDING + (INNER_HEIGHT - spanY * scale) / 2;
  return ({ lat, lng }: Coordinates): Point => [
    offsetX + (lng * lngScale - left) * scale,
    offsetY + (-lat - top) * scale,
  ];
}

function directionsUrl(entries: Entry[]): string {
  const stops = entries.map(({ place }) => `${place.lat},${place.lng}`);
  const params = new URLSearchParams({
    api: "1",
    origin: stops[0],
    destination: stops[stops.length - 1],
    waypoints: stops.slice(1, -1).join("|"),
  });
  return `https://www.google.com/maps/dir/?${params}`;
}

interface Props {
  days: TripDay[];
  activeDay: number;
}

/** Relative positions only. Google's terms don't allow Places data on another provider's map, so this isn't one. */
export default function RouteSketch({ days, activeDay }: Props) {
  const places = days.flatMap((day) => day.entries.map((entry) => entry.place));
  if (!places.length) return null;

  const project = createProjection(places);
  const { entries } = days[activeDay];
  const route = entries.map((entry) => project(entry.place));
  const names = entries.map((entry) => entry.place.name).join(", then ");
  return (
    <figure className="sketch">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Sketch of day ${activeDay + 1}: ${names || "no stops"}`}
      >
        {days.map(
          (day, i) =>
            i !== activeDay &&
            day.entries.map((entry) => {
              const [x, y] = project(entry.place);
              return (
                <circle
                  key={entry.id}
                  cx={x}
                  cy={y}
                  r={4}
                  fill={dayColor(i)}
                  opacity={0.55}
                />
              );
            }),
        )}
        <polyline
          points={route.map((point) => point.join()).join(" ")}
          fill="none"
          stroke={dayColor(activeDay)}
          strokeWidth={3}
          strokeDasharray="1 7"
          strokeLinecap="round"
        />
        {route.map(([x, y], i) => (
          <g key={entries[i].id}>
            <circle
              cx={x}
              cy={y}
              r={11}
              fill={dayColor(activeDay)}
              stroke={INK}
            />
            <text
              x={x}
              y={y + 4}
              textAnchor="middle"
              fontSize={12}
              fontWeight={700}
              fill={INK}
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        Day {activeDay + 1}, not to street level.{" "}
        {entries.length > 1 && (
          <a href={directionsUrl(entries)} target="_blank" rel="noreferrer">
            Open the route in Google Maps
          </a>
        )}
      </figcaption>
    </figure>
  );
}
