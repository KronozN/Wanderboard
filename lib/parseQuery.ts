import type { Style } from "./cost";
import type { Vibe } from "./types";
export interface ParsedQuery { place: string; days?: number; vibes: Vibe[]; style?: Style }

const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen"];
const VIBE_WORDS: Record<Vibe, RegExp> = {
  food: /\b(food|foodie|eat|eating|restaurants?|cafes?)\b/i,
  nature: /\b(nature|parks?|hik(?:e|es|ing)|outdoors?|wildlife)\b/i,
  culture: /\b(cultur(?:e|al)|museums?|art|galler(?:y|ies)|temples?|history|historic)\b/i,
  city: /\b(sightseeing|city break|shopping|landmarks)\b/i,
};
/** Rule-based reading of "three days exploring Melbourne". Plain place names pass through untouched. */
export function parseQuery(raw: string): ParsedQuery {
  const q = raw.trim().replace(/[.?!]+$/, "");
  const m = q.match(new RegExp(`\\b(\\d{1,2}|${NUM.slice(1).join("|")})[ -]days?\\b`, "i"));
  const n = m ? (/^\d/.test(m[1]) ? +m[1] : NUM.indexOf(m[1].toLowerCase())) : /\bweekend\b/i.test(q) ? 2 : /\b(a|one) week\b/i.test(q) ? 7 : undefined;
  const days = n && Math.min(14, Math.max(1, n));
  const lead = q.match(/^(.*?)\b(?:in|to|around|near|exploring|explore|visiting|visit)\s+(.+)$/i);
  if (!lead) {
    const place = q.replace(m?.[0] ?? /\bweekend\b/i, "").trim();
    return { place: place || q, days, vibes: [] };
  }
  const place = lead[2].split(/\s+(?:for|with|on|over|under|this|next)\s+/i)[0].trim();
  const rest = q.replace(place, "");
  return {
    place, days,
    vibes: (Object.keys(VIBE_WORDS) as Vibe[]).filter(v => VIBE_WORDS[v].test(rest)),
    style: /\b(affordable|cheap|budget)\b/i.test(rest) ? "budget" : /\b(luxury|premium)\b/i.test(rest) ? "luxury" : undefined,
  };
}
