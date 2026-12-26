import type { Style } from "./cost";
import { VIBES, type Vibe } from "./types";

export interface ParsedQuery {
  place: string;
  days?: number;
  travellers?: number;
  /** US$ for the whole group. */
  budget?: number;
  vibes: Vibe[];
  style?: Style;
}

export const MAX_TRIP_DAYS = 14;
export const MAX_TRAVELLERS = 20;
const WEEKEND_DAYS = 2;
const DAYS_PER_WEEK = 7;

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
const NUMBER = `(\\d{1,2}|an?|${NUMBER_WORDS.slice(1).join("|")})`;

/** Trip details, each with the preposition that leads into it: "for three days", "under $900". */
const LENGTH = new RegExp(
  `(?:\\b(?:for|in|over)\\s+)?\\b${NUMBER}[ -](day|week)s?\\b`,
  "i",
);
const WEEKEND =
  /(?:\b(?:for|in|over|on)\s+)?(?:\b(?:an?|the|this|next)\s+)?\bweekend\b/i;
const GROUP = new RegExp(
  `(?:\\b(?:for|with)\\s+)?(?:\\b(?:a\\s+)?(?:family|group) of ${NUMBER}\\b|\\b${NUMBER} (?:people|persons?|adults?|travell?ers?)\\b)`,
  "i",
);
const BUDGET =
  /(?:\b(?:under|below|within|with|on|for|up to)\s+)?(?:\b(?:an?|my)\s+)?(?:\bbudget of\s+)?(?:\bUS)?\$\s?(\d[\d,]*)(k\b)?(?:\s+budget\b)?/i;
const DETAILS = [LENGTH, WEEKEND, GROUP, BUDGET];

const LEAD_IN =
  /^(.*?)\b(?:in|to|around|near|exploring|explore|visiting|visit|tour of)\s+(.+)$/i;
const TRAILING_DETAIL = /\s+(?:for|with|on|over|under|this|next)\s+/i;
const LEADING_STYLE = /^(?:affordable|cheap|budget|luxury|premium)\s+/i;
const VIBE_WORDS: Record<Vibe, RegExp> = {
  food: /\b(food|foodie|eat|eating|restaurants?|cafes?)\b/i,
  nature: /\b(nature|parks?|hik(?:e|es|ing)|outdoors?|wildlife)\b/i,
  culture:
    /\b(cultur(?:e|al)|museums?|art|galler(?:y|ies)|temples?|history|historic)\b/i,
  city: /\b(sightseeing|city break|shopping|landmarks)\b/i,
};

function toNumber(text: string): number {
  if (/^\d/.test(text)) return Number(text);
  if (/^an?$/i.test(text)) return 1;
  return NUMBER_WORDS.indexOf(text.toLowerCase());
}

/** Zero is kept as 0, which callers treat as "not given". */
function parseDays(query: string): number | undefined {
  const length = query.match(LENGTH);
  if (length) {
    const [, count, unit] = length;
    const daysPerUnit = unit.toLowerCase() === "week" ? DAYS_PER_WEEK : 1;
    return Math.min(MAX_TRIP_DAYS, toNumber(count) * daysPerUnit);
  }
  return WEEKEND.test(query) ? WEEKEND_DAYS : undefined;
}

function parseTravellers(query: string): number | undefined {
  const group = query.match(GROUP);
  if (!group) return undefined;
  return Math.min(MAX_TRAVELLERS, toNumber(group[1] ?? group[2]));
}

function parseBudget(query: string): number | undefined {
  const budget = query.match(BUDGET);
  if (!budget) return undefined;
  const [, amount, thousands] = budget;
  return Number(amount.replaceAll(",", "")) * (thousands ? 1000 : 1);
}

function parseStyle(text: string): Style | undefined {
  if (/\b(affordable|cheap|budget)\b/i.test(text)) return "budget";
  if (/\b(luxury|premium)\b/i.test(text)) return "luxury";
  return undefined;
}

const removeDetails = (query: string) =>
  DETAILS.reduce((text, detail) => text.replace(detail, " "), query)
    .replace(/\s+/g, " ")
    .trim();

/** Rule-based reading of "three days exploring Melbourne for 2 people". Plain place names pass through untouched. */
export function parseQuery(raw: string): ParsedQuery {
  const query = raw.trim().replace(/[.?!]+$/, "");
  const details = {
    days: parseDays(query),
    travellers: parseTravellers(query),
    budget: parseBudget(query),
  };
  const request = removeDetails(query);
  // A preposition left at the front ("in Sydney") still has to count as a lead-in.
  const leadIn = request.match(LEAD_IN);

  if (!leadIn) {
    const place = request.replace(LEADING_STYLE, "");
    const styleWord = request.slice(0, request.length - place.length);
    return {
      ...details,
      place: place || query,
      vibes: [],
      style: parseStyle(styleWord),
    };
  }

  const place = leadIn[2].split(TRAILING_DETAIL)[0].trim();
  const rest = request.replace(place, "");
  return {
    ...details,
    place,
    vibes: VIBES.filter((vibe) => VIBE_WORDS[vibe].test(rest)),
    style: parseStyle(rest),
  };
}
