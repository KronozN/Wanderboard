import type { Festival } from "../types";
import { ProviderError, type EventsProvider } from "./types";

const CACHE_SECONDS = 6 * 60 * 60;

interface TicketmasterEvent {
  name: string;
  url?: string;
  dates?: { start?: { localDate?: string } };
  _embedded?: { venues?: { name?: string }[] };
}

function toFestivals(event: TicketmasterEvent, checkedAt: string): Festival[] {
  const date = event.dates?.start?.localDate;
  if (!date) return [];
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
  name: "ticketmaster",
  async between({ lat, lng }, from, to) {
    const key = process.env.TICKETMASTER_API_KEY;
    if (!key) return []; // optional provider
    const params = new URLSearchParams({
      apikey: key,
      latlong: `${lat},${lng}`,
      radius: "50",
      unit: "km",
      classificationName: "festival",
      size: "20",
      sort: "date,asc",
      startDateTime: `${from}T00:00:00Z`,
      endDateTime: `${to}T23:59:59Z`,
    });
    const response = await fetch(
      `https://app.ticketmaster.com/discovery/v2/events.json?${params}`,
      { next: { revalidate: CACHE_SECONDS } },
    );
    if (!response.ok)
      throw new ProviderError(`Ticketmaster returned ${response.status}`);

    const body = await response.json();
    // A cached response keeps its original date header, so this is when the data was really fetched.
    const fetchedAt = response.headers.get("date") ?? Date.now();
    const checkedAt = new Date(fetchedAt).toISOString();
    const events: TicketmasterEvent[] = body._embedded?.events ?? [];
    return events.flatMap((event) => toFestivals(event, checkedAt));
  },
};
