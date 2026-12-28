import { useState } from "react";
import type { Change, Picks, Proposal } from "@/lib/engine/adapt";
import { hhmm } from "@/lib/engine/time";
import { formatClock } from "@/lib/format";
import type { Trip } from "@/lib/types";

function signed(value: number, format: (amount: number) => string): string {
  if (value === 0) return "no change";
  return `${value > 0 ? "+" : "−"}${format(Math.abs(value))}`;
}

function confidenceLabel(confidence: number): string {
  if (confidence > 0.8) return "High";
  if (confidence > 0.5) return "Medium";
  return "Low";
}

function acceptLabel(accepted: number, total: number): string {
  const all = accepted === total && accepted > 1 ? "all " : "";
  return `Accept ${all}${accepted} ${accepted === 1 ? "change" : "changes"}`;
}

/** Starts with the best option chosen for every change. */
const defaultPicks = (changes: Change[]): Picks =>
  Object.fromEntries(
    changes.map(({ id, options }) => [id, options[0].place.id]),
  );

interface Props {
  trip: Trip;
  proposal: Proposal;
  warnings: string[];
  error: string;
  onApply: (picks: Picks) => void;
  onReject: () => void;
}

export default function ProposalReview({
  trip,
  proposal,
  warnings,
  error,
  onApply,
  onReject,
}: Props) {
  const { changes, unresolved, sources, createdAt, baseRev } = proposal;
  const [picks, setPicks] = useState(() => defaultPicks(changes));
  const accepted = Object.keys(picks).length;
  const isStale = trip.rev !== baseRev;

  function pick(changeId: string, placeId: string | null) {
    const { [changeId]: _previous, ...others } = picks;
    setPicks(placeId === null ? others : { ...others, [changeId]: placeId });
  }

  return (
    <section className="adapt" aria-label="Suggested changes">
      <h2>Suggested changes</h2>
      {changes.map((change) => (
        <ChangeOptions
          key={change.id}
          change={change}
          pickedId={picks[change.id]}
          onPick={(placeId) => pick(change.id, placeId)}
        />
      ))}
      {unresolved.map(({ entry, dayIndex, reason, note }) => (
        <p key={entry.id}>
          <b>
            Day {dayIndex + 1}, {entry.place.name}.
          </b>{" "}
          {reason} {note}
        </p>
      ))}
      {warnings.map((warning) => (
        <p key={warning} role="status">
          {warning}
        </p>
      ))}
      {isStale && (
        <p role="status">
          You've edited the trip since these were made. Dismiss them and check
          again.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        {changes.length > 0 && (
          <button
            className="go"
            disabled={!accepted || isStale}
            onClick={() => onApply(picks)}
          >
            {acceptLabel(accepted, changes.length)}
          </button>
        )}
        <button onClick={onReject}>
          {changes.length ? "Reject all" : "Dismiss"}
        </button>
      </div>
      <p className="muted">
        Based on {sources.join(" and ")}, checked {formatClock(createdAt)}.
        Travel to a new stop is an estimate until you accept it.
      </p>
    </section>
  );
}

interface ChangeOptionsProps {
  change: Change;
  pickedId: string | undefined;
  /** null keeps the original place. */
  onPick: (placeId: string | null) => void;
}

function ChangeOptions({ change, pickedId, onPick }: ChangeOptionsProps) {
  const { id, dayIndex, entry, reason, options } = change;
  const picked = options.find((option) => option.place.id === pickedId);
  return (
    <fieldset>
      <legend>
        Day {dayIndex + 1}, {hhmm(entry.start)}: {entry.place.name}
      </legend>
      <p>{reason}</p>
      {options.map(({ place, why }) => (
        <label key={place.id} className="opt">
          <input
            type="radio"
            name={id}
            checked={place.id === pickedId}
            onChange={() => onPick(place.id)}
          />
          <span>
            <b>{place.name}</b>
            <br />
            {why.join(", ")}.
          </span>
        </label>
      ))}
      <label className="opt">
        <input
          type="radio"
          name={id}
          checked={!picked}
          onChange={() => onPick(null)}
        />
        <span>Keep {entry.place.name}</span>
      </label>
      {picked && (
        <p className="delta">
          Cost {signed(picked.costDelta, (amount) => `$${amount}`)} per person.
          Travel {signed(picked.travelDelta, (amount) => `${amount} min`)}.{" "}
          {confidenceLabel(picked.confidence)} confidence in the data.
        </p>
      )}
    </fieldset>
  );
}
