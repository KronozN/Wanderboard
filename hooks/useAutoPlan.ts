import { useState } from "react";
import {
  autoPlan,
  type AutoPlanRequest,
  type AutoPlanResult,
} from "@/lib/autoPlan";
import { errorMessage } from "@/lib/client";
import { tasteNotes } from "@/lib/engine/taste";
import { searchNearby } from "@/lib/places";
import type { Trip } from "@/lib/types";
import { useOpenTrip } from "./useOpenTrip";

const SEARCH_RADIUS_KM = 15;
const NO_PLACES =
  "No places near there fit your request. Choose a city rather than a country, or remove an interest or the wheelchair requirement.";

/** What the traveller answers. Places are looked up from it. */
export type TripAnswers = Pick<
  AutoPlanRequest,
  "location" | "vibes" | "wheelchair" | "savedIds" | "feedback" | "plan"
>;
export type OverBudgetResult = Extract<AutoPlanResult, { kind: "overBudget" }>;

async function planFromAnswers(answers: TripAnswers): Promise<AutoPlanResult> {
  const nearby = await searchNearby({
    centre: answers.location,
    radius: SEARCH_RADIUS_KM,
  });
  return autoPlan({
    ...answers,
    radius: SEARCH_RADIUS_KM,
    places: nearby.places,
    planNotes: [
      ...tasteNotes(answers.feedback, nearby.places, answers.vibes),
      ...nearby.warnings,
    ],
  });
}

/** Builds a trip from the traveller's answers and opens it, or offers choices when the budget is too low. */
export function useAutoPlan() {
  const openTrip = useOpenTrip();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [overBudget, setOverBudget] = useState<OverBudgetResult | null>(null);

  async function open(trip: Trip) {
    try {
      await openTrip(trip);
    } catch (e) {
      setError(errorMessage(e));
    }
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
      if (result.kind === "ready") await open(result.trip);
      else if (result.kind === "overBudget") setOverBudget(result);
      else setError(NO_PLACES);
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  }

  return { busy, error, overBudget, plan, open, reset };
}
