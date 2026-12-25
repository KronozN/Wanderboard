"use client";
import { useState } from "react";
import type { Place, Vibe } from "@/lib/types";
import { styledCost, type Style } from "@/lib/cost";
import { duration } from "@/lib/engine/time";
import { toggleSaved } from "@/lib/store";
const EMOJI: Record<Vibe, string> = { food: "🍜", nature: "🌿", culture: "🏛️", city: "🌆" };
const LEVEL = ["Free", "Low cost", "Moderate", "Pricey", "Premium"];

export default function Postcard({ p, i, where, saved, on, full, tier, onCompare }: { p: Place; i: number; where: string; saved: boolean; tier: Style; on?: boolean; full?: boolean; onCompare?: () => void }) {
  const [broken, setBroken] = useState(false);
  return (
    <article className={`card ${on ? "on" : ""}`} style={{ ["--tilt" as string]: `${[-1.2, 0.8, -0.5, 1.1][i % 4]}deg` }}
      draggable={!!onCompare} onDragStart={e => { e.dataTransfer.setData("text/place", p.id); e.dataTransfer.effectAllowed = "copy"; }}>
      <div className={`art ${p.vibe}`}>
        <span aria-hidden="true">{EMOJI[p.vibe]}</span>
        {p.photo && !broken && <img src={`/api/photo?name=${encodeURIComponent(p.photo.name)}`} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} />}
        <div className="stamp" aria-label={`Rated ${p.rating.toFixed(1)} out of 5 on Google`}>{p.rating.toFixed(1)}<small>Google</small></div>
      </div>
      <div className="body">
        <h3>{p.name}</h3>
        <p className="where">{p.address ?? where}</p>
        {p.blurb && <p className="blurb">{p.blurb}</p>}
        <p className="meta">
          <span>{p.vibe}</span>
          <span>{p.reviews.toLocaleString("en-AU")} reviews</span>
          <span>about {duration(p.visitMins)}</span>
          <span>{p.priceLevel !== undefined ? LEVEL[p.priceLevel] : `est. $${styledCost(p, tier)}`}</span>
          {p.closed && <span className="alert">Listed as closed</span>}
        </p>
        <div className="row">
          <button aria-pressed={saved} onClick={() => toggleSaved(p, where)} aria-label={`${saved ? "Unsave" : "Save"} ${p.name}`}>{saved ? "Saved" : "Save"}</button>
          {onCompare && <button aria-pressed={!!on} disabled={!on && full} onClick={onCompare} aria-label={`${on ? "Remove from compare" : "Compare"}: ${p.name}`}>{on ? "Comparing" : "Compare"}</button>}
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${p.id}`} target="_blank" rel="noreferrer">Map</a>
        </div>
        {p.photo?.by && !broken && <p className="credit">Photo: {p.photo.byUri ? <a href={p.photo.byUri} target="_blank" rel="noreferrer">{p.photo.by}</a> : p.photo.by}</p>}
      </div>
    </article>
  );
}
