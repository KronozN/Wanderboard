import { styledCost } from "./cost";
import { quality } from "./engine/schedule";
import { distanceKm, type Coordinates } from "./geo";
import type { Place, Vibe } from "./types";

type Comparator = (a: Place, b: Place) => number;
interface SortOption {
  label: string;
  comparator: (centre: Coordinates) => Comparator;
}

export const SORTS = {
  high: {
    label: "Highest rated",
    comparator: () => (a, b) => b.rating - a.rating || b.reviews - a.reviews,
  },
  low: {
    label: "Lowest rated",
    comparator: () => (a, b) => a.rating - b.rating,
  },
  reviews: {
    label: "Most reviewed",
    comparator: () => (a, b) => b.reviews - a.reviews,
  },
  relevance: {
    label: "Rating and reviews combined",
    comparator: () => (a, b) => quality(b) - quality(a),
  },
  distance: {
    label: "Nearest to centre",
    comparator: (centre) => (a, b) =>
      distanceKm(centre, a) - distanceKm(centre, b),
  },
  cost: {
    label: "Lowest cost",
    comparator: () => (a, b) =>
      styledCost(a, "comfort") - styledCost(b, "comfort"),
  },
} satisfies Record<string, SortOption>;
export type Sort = keyof typeof SORTS;

export const ANY_PRICE = 4;

export interface Filters {
  vibes: Vibe[];
  wheelchair: boolean;
  maxPrice: number;
  /** Whether a price limit lets through places with no published price. */
  includeUnpriced: boolean;
  sort: Sort;
}

export const DEFAULT_FILTERS: Filters = {
  vibes: [],
  wheelchair: false,
  maxPrice: ANY_PRICE,
  includeUnpriced: false,
  sort: "high",
};

export function filterPlaces(
  places: Place[],
  { vibes, wheelchair, maxPrice, includeUnpriced, sort }: Filters,
  centre: Coordinates,
): Place[] {
  const isAffordable = ({ priceLevel }: Place) =>
    maxPrice === ANY_PRICE ||
    (priceLevel === undefined ? includeUnpriced : priceLevel <= maxPrice);
  const matches = (place: Place) =>
    (!vibes.length || vibes.includes(place.vibe)) &&
    (!wheelchair || place.wheelchair === true) &&
    isAffordable(place);
  return places.filter(matches).sort(SORTS[sort].comparator(centre));
}

/** How many places the price limit concerns that have no published price, whether or not they are shown. */
export function countUnpriced(
  places: Place[],
  filters: Filters,
  centre: Coordinates,
): number {
  if (filters.maxPrice === ANY_PRICE) return 0;
  const withUnpriced = { ...filters, includeUnpriced: true };
  return filterPlaces(places, withUnpriced, centre).filter(
    (place) => place.priceLevel === undefined,
  ).length;
}
