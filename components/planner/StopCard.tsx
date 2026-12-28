import { ENTRY_DRAG, entryDropTarget, startDrag } from "@/lib/drag";
import type { Disruption } from "@/lib/disruption";
import type { Issue } from "@/lib/engine/schedule";
import { hhmm } from "@/lib/engine/time";
import type { Style } from "@/lib/cost";
import type { Entry, Place } from "@/lib/types";
import type { RouteResult } from "@/lib/route";
import DisruptionNote from "./DisruptionNote";
import Hop from "./Hop";
import StopFacts from "./StopFacts";
import StopEditor, { type StopEditorProps } from "./StopEditor";

function describe({ vibe, exposure, address }: Place): string {
  const setting = exposure === "unknown" ? undefined : exposure;
  return [vibe, setting, address].filter(Boolean).join(", ");
}

interface Props extends StopEditorProps {
  entry: Entry;
  issues: Issue[];
  style: Style;
  /** From the stop before this one. */
  route?: RouteResult;
  /** On the way here. */
  disruptions?: Disruption[];
  timeZone?: string;
  parkAlerts?: string;
  isFirst: boolean;
  isLast: boolean;
  onShift: (offset: number) => void;
  /** Called with the id of another entry dropped on this one. */
  onDropEntry: (entryId: string) => void;
}

export default function StopCard({
  issues,
  style,
  route,
  disruptions = [],
  timeZone,
  parkAlerts,
  isFirst,
  isLast,
  onShift,
  onDropEntry,
  ...editorProps
}: Props) {
  const { entry, onPatch } = editorProps;
  const { place, start, dur } = entry;
  const isLocked = entry.lockedAt !== undefined;
  return (
    <li className={entry.done ? "done" : ""} {...entryDropTarget(onDropEntry)}>
      {!isFirst && <Hop route={route} estimate={entry.travel} />}
      {disruptions.map((disruption) => (
        <DisruptionNote
          key={disruption.id}
          disruption={disruption}
          timeZone={timeZone}
        />
      ))}
      <article>
        <div
          className="stop-head"
          draggable
          onDragStart={(e) => startDrag(e, ENTRY_DRAG, entry.id, "move")}
        >
          <time>
            {hhmm(start)}–{hhmm(start + dur)}
          </time>
          <h3>{place.name}</h3>
        </div>
        <p className="muted">{describe(place)}</p>
        {issues.map((issue) => (
          <p key={issue.kind} className="warn">
            {issue.msg}
          </p>
        ))}
        {!place.hours && (
          <p className="muted">
            Opening hours aren't published. Check before you go.
          </p>
        )}
        {entry.booking && <p>Booking: {entry.booking}</p>}
        {entry.notes && <p className="note">{entry.notes}</p>}
        <div className="row">
          <button
            onClick={() => onShift(-1)}
            disabled={isFirst}
            aria-label={`Move ${place.name} earlier`}
          >
            ↑
          </button>
          <button
            onClick={() => onShift(1)}
            disabled={isLast}
            aria-label={`Move ${place.name} later`}
          >
            ↓
          </button>
          <button
            aria-pressed={isLocked}
            onClick={() => onPatch({ lockedAt: isLocked ? undefined : start })}
            aria-label={`Lock time of ${place.name}`}
          >
            {isLocked ? "Locked" : "Lock time"}
          </button>
          <button
            aria-pressed={!!entry.done}
            onClick={() => onPatch({ done: !entry.done })}
            aria-label={`Mark ${place.name} done`}
          >
            Done
          </button>
        </div>
        <StopFacts place={place} style={style} parkAlerts={parkAlerts} />
        <StopEditor {...editorProps} />
      </article>
    </li>
  );
}
