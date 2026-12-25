import { dayColor } from "@/lib/engine/schedule";
import type { TripDay } from "@/lib/types";
const W = 320, H = 260, PAD = 24;
/** Relative positions only. Google's terms don't allow Places data on another provider's map, so this isn't one. */
export default function RouteSketch({ days, active }: { days: TripDay[]; active: number }) {
  const all = days.flatMap(d => d.entries.map(e => e.place)), day = days[active].entries;
  if (!all.length) return null;
  const k = Math.cos((all[0].lat * Math.PI) / 180);
  const xs = all.map(p => p.lng * k), ys = all.map(p => -p.lat);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const s = Math.min((W - 2 * PAD) / (w || 1e-6), (H - 2 * PAD) / (h || 1e-6), 1e5);
  const at = (p: { lat: number; lng: number }) => [PAD + (W - 2 * PAD - w * s) / 2 + (p.lng * k - x0) * s, PAD + (H - 2 * PAD - h * s) / 2 + (-p.lat - y0) * s];
  const pts = day.map(e => at(e.place)), stops = day.map(e => `${e.place.lat},${e.place.lng}`);
  const dir = new URLSearchParams({ api: "1", origin: stops[0] ?? "", destination: stops.at(-1) ?? "", waypoints: stops.slice(1, -1).join("|") });
  return (
    <figure className="sketch">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sketch of day ${active + 1}: ${day.map(e => e.place.name).join(", then ") || "no stops"}`}>
        {days.map((d, i) => i !== active && d.entries.map(e => { const [x, y] = at(e.place); return <circle key={e.id} cx={x} cy={y} r={4} fill={dayColor(i)} opacity={0.55} />; }))}
        <polyline points={pts.map(p => p.join()).join(" ")} fill="none" stroke={dayColor(active)} strokeWidth={3} strokeDasharray="1 7" strokeLinecap="round" />
        {pts.map(([x, y], i) => <g key={day[i].id}><circle cx={x} cy={y} r={11} fill={dayColor(active)} stroke="#282722" /><text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#282722">{i + 1}</text></g>)}
      </svg>
      <figcaption>Day {active + 1}, not to street level. {stops.length > 1 && <a href={`https://www.google.com/maps/dir/?${dir}`} target="_blank" rel="noreferrer">Open the route in Google Maps</a>}</figcaption>
    </figure>
  );
}
