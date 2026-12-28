import type { AffectedPart, Disruption, Ride } from "../disruption";
import { distanceKm } from "../geo";

/** Google and the operators can place the same station a little apart. */
const SAME_STOP_KM = 0.2;
/** Services run late, and travellers do too. */
const MARGIN_MS = 60 * 60 * 1000;

const plainName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bline\b/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function isSameLine(a: string[], b: string[]): boolean {
  const names = new Set(a.map(plainName).filter(Boolean));
  return b.some((name) => names.has(plainName(name)));
}

const isOnRide = ({ line, stop }: AffectedPart, ride: Ride) =>
  (!line || isSameLine(line, ride.line)) &&
  (!stop || ride.stops.some((at) => distanceKm(at, stop) <= SAME_STOP_KM));

/** An alert without dates is taken to be going on now, with no end in sight. */
const isDuring = ({ periods }: Disruption, from: number, to: number) =>
  !periods.length ||
  periods.some(
    (period) =>
      (!period.from || Date.parse(period.from) <= to) &&
      (!period.to || Date.parse(period.to) >= from),
  );

interface Journey {
  rides: Ride[];
  /** ISO time. */
  departure: string;
  minutes: number;
  wheelchair: boolean;
}

/** The disruptions that a journey runs into. */
export function disruptionsOn(
  { rides, departure, minutes, wheelchair }: Journey,
  disruptions: Disruption[],
): Disruption[] {
  const start = Date.parse(departure);
  return disruptions.filter(
    (disruption) =>
      (wheelchair || !disruption.isAccessOnly) &&
      isDuring(
        disruption,
        start - MARGIN_MS,
        start + minutes * 60_000 + MARGIN_MS,
      ) &&
      rides.some((ride) =>
        disruption.affects.some((part) => isOnRide(part, ride)),
      ),
  );
}
