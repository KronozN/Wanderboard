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
import type { Forecast, Place, Trip } from "@/lib/types";

interface AdaptationInput {
  trip: Trip;
  forecast: Forecast | null;
  today: string;
  loadPlaces: () => Promise<Place[]>;
  save: (trip: Trip) => boolean;
}

/** Finds stops that no longer work, suggests swaps, and applies the ones the traveller accepts. */
export function useAdaptation({
  trip,
  forecast,
  today,
  loadPlaces,
  save,
}: AdaptationInput) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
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
      setProposal(propose(trip, affected, await loadPlaces(), sources));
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
    const result = applyProposal(trip, proposal, picks);
    if (!result.ok) setError(result.error);
    else if (save(result.trip)) dismiss();
  }

  return { affected, proposal, busy, error, check, apply, dismiss };
}
export type Adaptation = ReturnType<typeof useAdaptation>;
