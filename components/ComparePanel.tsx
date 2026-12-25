"use client";
import { useState } from "react";
import type { Place } from "@/lib/types";
import { km } from "@/lib/geo";
import { styledCost, type Style } from "@/lib/cost";
import { duration, openDaysPerWeek } from "@/lib/engine/time";

type Row = { label: string; show: (p: Place) => string; val?: (p: Place) => number; best?: "max" | "min" };
export default function ComparePanel({ items, center, tier, onAdd, onMove, onRemove, onClear }: {
  items: Place[]; center: { lat: number; lng: number }; tier: Style;
  onAdd: (id: string) => void; onMove: (id: string, by: number) => void; onRemove: (id: string) => void; onClear: () => void;
}) {
  const [over, setOver] = useState(false);
  const rows: Row[] = [
    { label: "Google rating", val: p => p.rating, show: p => p.rating.toFixed(1), best: "max" },
    { label: "Reviews", val: p => p.reviews, show: p => p.reviews.toLocaleString("en-AU"), best: "max" },
    { label: "Est. cost per person", val: p => styledCost(p, tier), show: p => (styledCost(p, tier) ? `$${styledCost(p, tier)}` : "Free"), best: "min" },
    { label: "From centre", val: p => km(center, p), show: p => `${km(center, p).toFixed(1)} km`, best: "min" },
    { label: "Category", show: p => p.vibe },
    { label: "Setting", show: p => (p.exposure === "unknown" ? "Not known" : p.exposure) },
    { label: "Typical visit", show: p => duration(p.visitMins) },
    { label: "Opening", show: p => { const n = openDaysPerWeek(p); return n === undefined ? "Not published" : `${n} days a week`; } },
    { label: "Wheelchair entrance", show: p => (p.wheelchair === undefined ? "Not published" : p.wheelchair ? "Yes" : "No") },
  ];
  const isBest = (r: Row, p: Place) => {
    if (!r.val || items.length < 2) return false;
    const v = items.map(r.val), b = r.best === "max" ? Math.max(...v) : Math.min(...v);
    return r.val(p) === b && v.filter(x => x === b).length === 1; // ties have no winner
  };
  return (
    <aside className={`cmp ${over ? "over" : ""}`} aria-label="Compare places"
      onDragOver={e => { if (e.dataTransfer.types.includes("text/place")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); onAdd(e.dataTransfer.getData("text/place")); }}>
      {items.length > 0 && <div className="cmp-top"><h2>Compare {items.length} of 3</h2><button onClick={onClear}>Clear</button></div>}
      {items.length < 2 && <p>{items.length ? "Add another postcard to compare." : "Drag postcards here to compare them, or use their Compare button."}</p>}
      {items.length > 0 && <div className="scroll"><table>
        <thead><tr><td />{items.map((p, i) => <th key={p.id} scope="col">{p.name}
          <span className="tools">
            <button disabled={!i} onClick={() => onMove(p.id, -1)} aria-label={`Move ${p.name} left`}>←</button>
            <button disabled={i === items.length - 1} onClick={() => onMove(p.id, 1)} aria-label={`Move ${p.name} right`}>→</button>
            <button onClick={() => onRemove(p.id)} aria-label={`Remove ${p.name}`}>×</button>
          </span></th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.label}><th scope="row">{r.label}</th>{items.map(p => <td key={p.id} className={isBest(r, p) ? "best" : ""}>{r.show(p)}{isBest(r, p) && <em>Best</em>}</td>)}</tr>)}</tbody>
      </table></div>}
    </aside>
  );
}
