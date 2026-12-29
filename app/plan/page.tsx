"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import OverBudget from "@/components/autoplan/OverBudget";
import DestinationInput from "@/components/DestinationInput";
import FeedbackSummary from "@/components/FeedbackSummary";
import { useLibrary } from "@/components/LibraryProvider";
import PlanFields from "@/components/PlanFields";
import VibeButtons from "@/components/VibeButtons";
import { useAutoPlan } from "@/hooks/useAutoPlan";
import { useDestinationSearch } from "@/hooks/useDestinationSearch";
import type { AutoPlanOptions, StyleChoice } from "@/lib/autoPlan";
import { STYLE, STYLES } from "@/lib/cost";
import { DEFAULT_PLAN, planFromQuery } from "@/lib/createTrip";
import { addDays, localToday } from "@/lib/engine/time";
import { parseQuery } from "@/lib/parseQuery";
import type { Location, Vibe } from "@/lib/types";

export default function PlanForMe() {
  const { library } = useLibrary();
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<Location | null>(null);
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const [wheelchair, setWheelchair] = useState(false);
  const [plan, setPlan] = useState<AutoPlanOptions>({
    ...DEFAULT_PLAN,
    style: "auto",
  });

  const parsed = useMemo(() => parseQuery(query), [query]);
  const search = useDestinationSearch(parsed.place, !location);
  const autoPlan = useAutoPlan();
  const error = autoPlan.error || (location ? "" : search.error);

  const updatePlan = (patch: Partial<AutoPlanOptions>) =>
    setPlan((current) => ({ ...current, ...patch }));

  // Set after mount so server and browser clocks can't disagree.
  useEffect(() => updatePlan({ start: addDays(localToday(), 1) }), []);

  function changeQuery(text: string) {
    setQuery(text);
    setLocation(null);
  }

  function changeVibes(chosen: Vibe[]) {
    setVibes(chosen);
    autoPlan.reset();
  }

  function toggleWheelchair() {
    setWheelchair(!wheelchair);
    autoPlan.reset();
  }

  function chooseDestination(chosen: Location) {
    setLocation(chosen);
    setQuery(chosen.label);
    if (parsed.vibes.length) setVibes(parsed.vibes);
    updatePlan(planFromQuery(parsed));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!location) return;
    const savedIds = new Set(library?.saved.map(({ placeId }) => placeId));
    const feedback = library?.feedback ?? [];
    autoPlan.plan({ location, vibes, wheelchair, savedIds, feedback, plan });
  }

  return (
    <>
      <form onSubmit={submit} onChange={autoPlan.reset}>
        <section className="hero">
          <h1>Plan a trip for me</h1>
          <p>
            Answer a few questions and get a day-by-day itinerary that fits your
            budget. You can change anything afterwards.
          </p>
          <h2>Where are you going?</h2>
          <DestinationInput
            query={query}
            suggestions={search.suggestions}
            onQueryChange={changeQuery}
            onChoose={chooseDestination}
          />
          <p className="muted">
            Pick a city from the list. You can also type the whole request, like
            “4 days in Sydney for 2 people under $1500”.
          </p>
        </section>

        <section className="plan">
          <h2>When, who and how much?</h2>
          <div className="fields">
            <PlanFields plan={plan} onChange={updatePlan} />
            <label>
              Style
              <select
                value={plan.style}
                onChange={(e) =>
                  updatePlan({ style: e.target.value as StyleChoice })
                }
              >
                <option value="auto">Best my budget covers</option>
                {STYLES.map((style) => (
                  <option key={style} value={style}>
                    {STYLE[style].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <h2>What do you enjoy?</h2>
          <div className="chips" role="group" aria-label="Interests">
            <VibeButtons selected={vibes} onChange={changeVibes} />
            <button
              type="button"
              aria-pressed={wheelchair}
              onClick={toggleWheelchair}
            >
              Wheelchair entrance
            </button>
          </div>
          <p className="muted">
            Leave these off for a mix of everything. Saved places go first.
          </p>
          <FeedbackSummary />
          <button className="go" disabled={!location || autoPlan.busy}>
            {autoPlan.busy ? "Building your itinerary…" : "Build my itinerary"}
          </button>
          {!location && (
            <p className="muted">Choose a destination from the list first.</p>
          )}
        </section>
      </form>
      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}
      {autoPlan.overBudget && (
        <OverBudget result={autoPlan.overBudget} onChoose={autoPlan.open} />
      )}
    </>
  );
}
