import { useState } from "react";
import {
  autoPlan,
  type AutoPlanRequest,
  type AutoPlanResult,
} from "@/lib/autoPlan";
import { errorMessage, fetchFestivals, fetchPlaces } from "@/lib/client";
import { lastDayOf } from "@/lib/engine/time";
import type { Trip } from "@/lib/types";
import { NOT_STORED, useOpenTrip } from "./useOpenTrip";

const SEARCH_RADIUS_KM = 15;
const NO_PLACES =
  "No places near there fit your request. Choose a city rather than a country, or remove an interest or the wheelchair requirement.";

/** What the traveller answers. Places and festivals are looked up from it. */
export type TripAnswers = Pick<
  AutoPlanRequest,
  "location" | "vibes" | "wheelchair" | "savedIds" | "plan"
>;
export type OverBudgetResult = Extract<AutoPlanResult, { kind: "overBudget" }>;

async function planFromAnswers(answers: TripAnswers): Promise<AutoPlanResult> {
  const { location, plan } = answers;
  const lastDay = lastDayOf(plan.start, plan.days);
  const [nearby, festivals] = await Promise.all([
    fetchPlaces(location, SEARCH_RADIUS_KM),
    fetchFestivals(location, plan.start, lastDay),
  ]);
  return autoPlan({
    ...answers,
    radius: SEARCH_RADIUS_KM,
    places: nearby.places,
    festivals: festivals.events,
    planNotes: [...nearby.warnings, ...festivals.warnings],
  });
}

/** Builds a trip from the traveller's answers and opens it, or offers choices when the budget is too low. */
export function useAutoPlan() {
  const openTrip = useOpenTrip();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [overBudget, setOverBudget] = useState<OverBudgetResult | null>(null);

  function open(trip: Trip) {
    if (!openTrip(trip)) setError(NOT_STORED);
  }

  function reset() {
    setError("");
    setOverBudget(null);
  }

  async function plan(answers: TripAnswers) {
    setBusy(true);
    reset();
    try {
      const result = await planFromAnswers(answers);
      if (result.kind === "ready") open(result.trip);
      else if (result.kind === "overBudget") setOverBudget(result);
      else setError(NO_PLACES);
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  }

  return { busy, error, overBudget, plan, open, reset };
}
