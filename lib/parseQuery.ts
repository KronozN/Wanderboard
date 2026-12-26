import type { Style } from "./cost";
import { VIBES, type Vibe } from "./types";

export interface ParsedQuery {
  place: string;
  days?: number;
  vibes: Vibe[];
  style?: Style;
}

export const MAX_TRIP_DAYS = 14;

/** Each word's index is its value. */
const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
];
const DAY_COUNT = new RegExp(
  `\\b(\\d{1,2}|${NUMBER_WORDS.slice(1).join("|")})[ -]days?\\b`,
  "i",
);
const WEEKEND = /\bweekend\b/i;
const ONE_WEEK = /\b(a|one) week\b/i;
const LEAD_IN =
  /^(.*?)\b(?:in|to|around|near|exploring|explore|visiting|visit)\s+(.+)$/i;
const TRAILING_DETAIL = /\s+(?:for|with|on|over|under|this|next)\s+/i;
const VIBE_WORDS: Record<Vibe, RegExp> = {
  food: /\b(food|foodie|eat|eating|restaurants?|cafes?)\b/i,
  nature: /\b(nature|parks?|hik(?:e|es|ing)|outdoors?|wildlife)\b/i,
  culture:
    /\b(cultur(?:e|al)|museums?|art|galler(?:y|ies)|temples?|history|historic)\b/i,
  city: /\b(sightseeing|city break|shopping|landmarks)\b/i,
};

function parseDays(query: string): number | undefined {
  const count = query.match(DAY_COUNT)?.[1];
  if (count) {
    const days = /^\d/.test(count)
      ? Number(count)
      : NUMBER_WORDS.indexOf(count.toLowerCase());
    // "0 days" is kept as 0, which callers treat as "not given".
    return days && Math.min(MAX_TRIP_DAYS, days);
  }
  if (WEEKEND.test(query)) return 2;
  if (ONE_WEEK.test(query)) return 7;
  return undefined;
}

function parseStyle(text: string): Style | undefined {
  if (/\b(affordable|cheap|budget)\b/i.test(text)) return "budget";
  if (/\b(luxury|premium)\b/i.test(text)) return "luxury";
  return undefined;
}

/** Rule-based reading of "three days exploring Melbourne". Plain place names pass through untouched. */
export function parseQuery(raw: string): ParsedQuery {
  const query = raw.trim().replace(/[.?!]+$/, "");
  const days = parseDays(query);
  const leadIn = query.match(LEAD_IN);

  if (!leadIn) {
    const dayPhrase = query.match(DAY_COUNT)?.[0] ?? WEEKEND;
    const place = query.replace(dayPhrase, "").trim();
    return { place: place || query, days, vibes: [] };
  }

  const place = leadIn[2].split(TRAILING_DETAIL)[0].trim();
  const rest = query.replace(place, "");
  return {
    place,
    days,
    vibes: VIBES.filter((vibe) => VIBE_WORDS[vibe].test(rest)),
    style: parseStyle(rest),
  };
}
