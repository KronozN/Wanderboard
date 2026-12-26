export interface Coordinates {
  lat: number;
  lng: number;
}

/** False for missing, non-numeric or out-of-range values, which providers do sometimes send. */
export const isCoordinates = (
  value: Partial<Coordinates>,
): value is Coordinates =>
  Number.isFinite(value.lat) &&
  Number.isFinite(value.lng) &&
  Math.abs(value.lat!) <= 90 &&
  Math.abs(value.lng!) <= 180;

const EARTH_DIAMETER_KM = 12742;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line (great-circle) distance. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const haversine =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) *
      Math.cos(toRadians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return EARTH_DIAMETER_KM * Math.asin(Math.sqrt(haversine));
}
