import type { Adaptation } from "@/hooks/useAdaptation";
import { isWeatherTrigger } from "@/lib/engine/adapt";
import { forecastConfidence } from "@/lib/engine/confidence";
import type { Trip } from "@/lib/types";
import ProposalReview from "./ProposalReview";

interface Props {
  trip: Trip;
  today: string;
  adaptation: Adaptation;
}

export default function AdaptPanel({ trip, today, adaptation }: Props) {
  const { affected, proposal, warnings, busy, error, check, apply, dismiss } =
    adaptation;
  if (proposal)
    return (
      <ProposalReview
        key={proposal.createdAt}
        trip={trip}
        proposal={proposal}
        warnings={warnings}
        error={error}
        onApply={apply}
        onReject={dismiss}
      />
    );
  if (!affected.length) return null;

  const isEarlyForecast = affected.some(
    ({ trigger, dayIndex }) =>
      isWeatherTrigger(trigger) &&
      forecastConfidence(trip.days[dayIndex].date, today) === "low",
  );
  const subject =
    affected.length === 1 ? "One stop needs" : `${affected.length} stops need`;
  return (
    <section className="adapt" aria-label="Plan check">
      <h2>{subject} a second look</h2>
      <ul>
        {affected.map(({ entry, dayIndex, reason }) => (
          <li key={entry.id}>
            <b>
              Day {dayIndex + 1}, {entry.place.name}.
            </b>{" "}
            {reason}
          </li>
        ))}
      </ul>
      {isEarlyForecast && (
        <p>
          Forecasts more than a week ahead often change, so you may want to wait
          before swapping.
        </p>
      )}
      <button className="go" onClick={check} disabled={busy}>
        {busy ? "Looking nearby…" : "Suggest alternatives"}
      </button>
      {error && <p role="alert">{error}</p>}
      <p className="muted">Nothing changes until you accept it.</p>
    </section>
  );
}
