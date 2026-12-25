"use client";
import { useState } from "react";
import type { Affected, Proposal } from "@/lib/engine/adapt";
import { hhmm } from "@/lib/engine/time";
import type { Trip } from "@/lib/types";
const signed = (n: number, unit: string) => (n === 0 ? "no change" : `${n > 0 ? "+" : "−"}${unit === "$" ? `$${Math.abs(n)}` : `${Math.abs(n)} ${unit}`}`);
const sure = (c: number) => (c > 0.8 ? "High" : c > 0.5 ? "Medium" : "Low");

export default function AdaptPanel({ trip, affected, proposal, busy, error, onCheck, onApply, onReject }: {
  trip: Trip; affected: Affected[]; proposal: Proposal | null; busy: boolean; error: string;
  onCheck: () => void; onApply: (picks: Record<string, string>) => void; onReject: () => void;
}) {
  if (!proposal) return affected.length ? (
    <section className="adapt" aria-label="Plan check">
      <h2>{affected.length === 1 ? "One stop needs" : `${affected.length} stops need`} a second look</h2>
      <ul>{affected.map(a => <li key={a.entry.id}><b>Day {a.dayIndex + 1}, {a.entry.place.name}.</b> {a.reason}</li>)}</ul>
      <button className="go" onClick={onCheck} disabled={busy}>{busy ? "Looking nearby…" : "Suggest alternatives"}</button>
      {error && <p role="alert">{error}</p>}
      <p className="muted">Nothing changes until you accept it.</p>
    </section>) : null;
  return <Review key={proposal.createdAt} {...{ trip, proposal, error, onApply, onReject }} />;
}

function Review({ trip, proposal, error, onApply, onReject }: { trip: Trip; proposal: Proposal; error: string; onApply: (p: Record<string, string>) => void; onReject: () => void }) {
  const [picks, setPicks] = useState<Record<string, string>>(() => Object.fromEntries(proposal.changes.map(c => [c.id, c.options[0].place.id])));
  const n = Object.keys(picks).length, stale = trip.rev !== proposal.baseRev;
  return (
    <section className="adapt" aria-label="Suggested changes">
      <h2>Suggested changes</h2>
      {proposal.changes.map(c => {
        const o = c.options.find(x => x.place.id === picks[c.id]);
        return (
          <fieldset key={c.id}>
            <legend>Day {c.dayIndex + 1}, {hhmm(c.entry.start)}: {c.entry.place.name}</legend>
            <p>{c.reason}</p>
            {c.options.map(x => <label key={x.place.id} className="opt"><input type="radio" name={c.id} checked={picks[c.id] === x.place.id} onChange={() => setPicks({ ...picks, [c.id]: x.place.id })} /><span><b>{x.place.name}</b><br />{x.why.join(", ")}.</span></label>)}
            <label className="opt"><input type="radio" name={c.id} checked={!o} onChange={() => { const { [c.id]: _, ...rest } = picks; setPicks(rest); }} /><span>Keep {c.entry.place.name}</span></label>
            {o && <p className="delta">Cost {signed(o.costDelta, "$")}. Travel {signed(o.travelDelta, "min")}. {sure(o.confidence)} confidence in the data.</p>}
          </fieldset>);
      })}
      {proposal.unresolved.map(u => <p key={u.entry.id}><b>Day {u.dayIndex + 1}, {u.entry.place.name}.</b> {u.reason} {u.note}</p>)}
      {stale && <p role="status">You've edited the trip since these were made. Dismiss them and check again.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        {proposal.changes.length > 0 && <button className="go" disabled={!n || stale} onClick={() => onApply(picks)}>Accept {n === proposal.changes.length && n > 1 ? "all " : ""}{n} {n === 1 ? "change" : "changes"}</button>}
        <button onClick={onReject}>{proposal.changes.length ? "Reject all" : "Dismiss"}</button>
      </div>
      <p className="muted">Based on {proposal.sources.join(" and ")}, checked {new Date(proposal.createdAt).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" })}. Travel times are estimates.</p>
    </section>
  );
}
