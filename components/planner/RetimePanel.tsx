import type { Retiming } from "@/lib/engine/retime";
import { hhmm } from "@/lib/engine/time";

interface Props {
  retimings: Retiming[];
  onAccept: (retiming: Retiming) => void;
}

/** Offers new times for days without enough time to travel. */
export default function RetimePanel({ retimings, onAccept }: Props) {
  return retimings.map((retiming) => {
    const { dayIndex, entries, moves, newIssues } = retiming;
    const nameOf = (entryId: string) =>
      entries.find((entry) => entry.id === entryId)?.place.name;
    return (
      <section
        key={dayIndex}
        className="adapt"
        aria-label={`New times for day ${dayIndex + 1}`}
      >
        <h2>Day {dayIndex + 1} needs more travel time</h2>
        <ul>
          {moves.map(({ entry, newStart }) => (
            <li key={entry.id}>
              <b>{entry.place.name}</b>: {hhmm(entry.start)} to {hhmm(newStart)}
            </li>
          ))}
        </ul>
        {newIssues.map(({ entryId, kind, msg }) => (
          <p key={entryId + kind} className="warn">
            With these times, {nameOf(entryId)}: {msg}
          </p>
        ))}
        <button className="go" onClick={() => onAccept(retiming)}>
          Use these times
        </button>
        <p className="muted">Nothing changes until you accept it.</p>
      </section>
    );
  });
}
