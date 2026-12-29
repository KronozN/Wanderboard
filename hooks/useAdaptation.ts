import { useMemo, useState } from "react";
import { errorMessage } from "@/lib/client";
import {
  applyProposal,
  findAffected,
  isWeatherTrigger,
  propose,
  type Picks,
  type Proposal,
} from "@/lib/engine/adapt";
import type { TravelTime } from "@/lib/engine/schedule";
import type { Forecast, PlaceSearch, Trip } from "@/lib/types";

interface AdaptationInput {
  trip: Trip;
  forecast: Forecast | null;
  today: string;
  travel: TravelTime;
  /** Ids of places the traveller said are not for them. */
  disliked: Set<string>;
  loadPlaces: () => Promise<PlaceSearch>;
  save: (trip: Trip, versionLabel: string) => void;
}

/** Finds stops that no longer work, suggests swaps, and applies the ones the traveller accepts. */
export function useAdaptation({
  trip,
  forecast,
  today,
  travel,
  disliked,
  loadPlaces,
  save,
}: AdaptationInput) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  /** Gaps in the search behind the proposal. */
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const affected = useMemo(
    () => findAffected(trip, forecast, today),
    [trip, forecast, today],
  );

  async function check() {
    setBusy(true);
    setError("");
    try {
      const usesForecast = affected.some((item) =>
        isWeatherTrigger(item.trigger),
      );
      const sources = [
        ...(usesForecast && forecast ? [forecast.source] : []),
        "Google Places",
      ];
      const nearby = await loadPlaces();
      const candidates = nearby.places.filter(({ id }) => !disliked.has(id));
      setProposal(propose(trip, affected, candidates, sources, travel));
      setWarnings(nearby.warnings);
    } catch (e) {
      setError(`Couldn't look for alternatives. ${errorMessage(e)}`);
    }
    setBusy(false);
  }

  function dismiss() {
    setProposal(null);
    setError("");
  }

  function apply(picks: Picks) {
    if (!proposal) return;
    const result = applyProposal(trip, proposal, picks, travel);
    if (!result.ok) setError(result.error);
    else {
      save(result.trip, result.versionLabel);
      dismiss();
    }
  }

  return { affected, proposal, warnings, busy, error, check, apply, dismiss };
}
export type Adaptation = ReturnType<typeof useAdaptation>;
