import { isIsoDate } from "../engine/time";
import type { Festival } from "../types";
import { requestJson } from "./request";
import type { EventsProvider } from "./types";

const CACHE_SECONDS = 6 * 60 * 60;

const MAX_EVENTS = 100;

interface TicketmasterEvent {
  name: string;
  url?: string;
  dates?: { start?: { localDate?: string } };
  _embedded?: { venues?: { name?: string }[] };
}

interface TicketmasterResponse {
  _embedded?: { events?: TicketmasterEvent[] };
  page?: { totalElements?: number };
}

function toFestivals(event: TicketmasterEvent, checkedAt: string): Festival[] {
  const date = event.dates?.start?.localDate;
  if (!date || !isIsoDate(date)) return [];
  return [
    {
      name: event.name,
      venue: event._embedded?.venues?.[0]?.name ?? "",
      from: date,
      to: date,
      blurb: "Listed on Ticketmaster.",
      recurring: false,
      url: event.url,
      source: "Ticketmaster",
      checkedAt,
    },
  ];
}

export const ticketmaster: EventsProvider = {
  name: "Ticketmaster",
  async between({ lat, lng }, from, to) {
    const key = process.env.TICKETMASTER_API_KEY;
    if (!key) return { events: [], warnings: [] }; // optional provider
    const params = new URLSearchParams({
      apikey: key,
      latlong: `${lat},${lng}`,
      radius: "50",
      unit: "km",
      classificationName: "festival",
      size: String(MAX_EVENTS),
      sort: "date,asc",
      startDateTime: `${from}T00:00:00Z`,
      endDateTime: `${to}T23:59:59Z`,
    });
    const { body, fetchedAt } = await requestJson<TicketmasterResponse>(
      "Ticketmaster",
      `https://app.ticketmaster.com/discovery/v2/events.json?${params}`,
      { next: { revalidate: CACHE_SECONDS } },
    );
    const events = body._embedded?.events ?? [];
    const isCut = (body.page?.totalElements ?? 0) > events.length;
    return {
      events: events.flatMap((event) => toFestivals(event, fetchedAt)),
      warnings: isCut
        ? ["Ticketmaster lists more events than are included here."]
        : [],
    };
  },
};
