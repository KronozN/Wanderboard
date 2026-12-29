"use client";
import { useEffect, useMemo, useState } from "react";
import ComparePanel from "@/components/discover/ComparePanel";
import DestinationSearch from "@/components/discover/DestinationSearch";
import FilterBar from "@/components/discover/FilterBar";
import PlaceGrid from "@/components/discover/PlaceGrid";
import PlanForm from "@/components/discover/PlanForm";
import UnpricedNotice from "@/components/discover/UnpricedNotice";
import { useLibrary } from "@/components/LibraryProvider";
import { useCompare } from "@/hooks/useCompare";
import { useDestinationSearch } from "@/hooks/useDestinationSearch";
import { usePlaces } from "@/hooks/usePlaces";
import {
  DEFAULT_PLAN,
  planFromQuery,
  type PlanOptions,
} from "@/lib/createTrip";
import { addDays, localToday } from "@/lib/engine/time";
import { parseQuery } from "@/lib/parseQuery";
import {
  countUnpriced,
  DEFAULT_FILTERS,
  filterPlaces,
  type Filters,
} from "@/lib/placeFilters";
import type { Location } from "@/lib/types";

const DEFAULT_RADIUS_KM = 15;

export default function Discover() {
  const { library } = useLibrary();
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<Location | null>(null);
  const [radius, setRadius] = useState(DEFAULT_RADIUS_KM);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [plan, setPlan] = useState(DEFAULT_PLAN);

  const parsed = useMemo(() => parseQuery(query), [query]);
  const search = useDestinationSearch(parsed.place, !location);
  const nearby = usePlaces(location, radius);
  const { places, loading } = nearby;
  const compare = useCompare(places);
  const results = useMemo(
    () => (location ? filterPlaces(places, filters, location) : []),
    [places, filters, location],
  );
  const savedIds = new Set(library?.saved.map(({ placeId }) => placeId));
  const error = location ? nearby.error : search.error;

  const updateFilters = (patch: Partial<Filters>) =>
    setFilters((current) => ({ ...current, ...patch }));
  const updatePlan = (patch: Partial<PlanOptions>) =>
    setPlan((current) => ({ ...current, ...patch }));

  // Set after mount so server and browser clocks can't disagree.
  useEffect(() => updatePlan({ start: addDays(localToday(), 1) }), []);

  function changeQuery(text: string) {
    setQuery(text);
    setLocation(null);
  }

  function chooseDestination(chosen: Location) {
    setLocation(chosen);
    setQuery(chosen.label);
    updateFilters({ vibes: parsed.vibes });
    updatePlan(planFromQuery(parsed));
  }

  return (
    <>
      <DestinationSearch
        query={query}
        suggestions={search.suggestions}
        showExamples={!location}
        onQueryChange={changeQuery}
        onChoose={chooseDestination}
      />
      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}

      {location && (
        <>
          <FilterBar
            filters={filters}
            radius={radius}
            onChange={updateFilters}
            onRadiusChange={setRadius}
          />
          {!loading &&
            nearby.warnings.map((warning) => (
              <p key={warning} className="banner" role="status">
                {warning}
              </p>
            ))}
          {!loading && (
            <UnpricedNotice
              count={countUnpriced(places, filters, location)}
              included={filters.includeUnpriced}
              onChange={(includeUnpriced) => updateFilters({ includeUnpriced })}
            />
          )}
          {loading ? (
            <LoadingGrid />
          ) : (
            <PlaceGrid
              places={results}
              hasUnfiltered={places.length > 0}
              where={location.label}
              style={plan.style}
              savedIds={savedIds}
              compare={compare}
            />
          )}
          {places.length > 0 && !loading && (
            <PlanForm
              location={location}
              radius={radius}
              places={places}
              placeWarnings={nearby.warnings}
              filters={filters}
              savedIds={savedIds}
              feedback={library?.feedback ?? []}
              plan={plan}
              onChange={updatePlan}
            />
          )}
          {places.length > 0 && (
            <ComparePanel
              compare={compare}
              centre={location}
              style={plan.style}
            />
          )}
          <p className="muted">
            Places, ratings and photos from Google Maps. Costs and visit times
            are our estimates.
          </p>
        </>
      )}
    </>
  );
}

function LoadingGrid() {
  return (
    <div className="grid" role="status" aria-label="Loading places">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
