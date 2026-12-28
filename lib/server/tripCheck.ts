import { findAffected, type Affected } from "../engine/adapt";
import { addDays, dateLabel, hhmm, tripLength } from "../engine/time";
import { hoursDuring, isSevere, isWet } from "../engine/weather";
import { gonePlace } from "../placeDetails";
import { placesProvider, weatherProvider } from "../providers";
import type { StoredEntry, TripListing } from "../storedTrip";
import { dateAt } from "../timeZone";
import type { Forecast, Trip } from "../types";
import type { Database } from "./db";
import { sendEmail } from "./email";
import { requiredEnv } from "./env";
import { reportError } from "./report";
import {
  claimTrip,
  dueTrips,
  rememberNotified,
  type WatchedTrip,
} from "./tripAlerts";

// The background check. It tells travellers about problems and never changes a trip.

/** Beyond this, forecasts change too often to be worth an email. */
const DAYS_AHEAD = 7;
/** Days before a visit when its place is looked up. Each lookup is billed. */
const VENUE_CHECK_DAYS = [7, 3, 1];
const MAX_TRIPS_PER_RUN = 200;
const TRIPS_AT_ONCE = 5;

export interface CheckSummary {
  checked: number;
  emailed: number;
  failed: number;
}

/** One problem with one stop. The date leads, so that old keys can be dropped. */
const keyOf = (date: string, entryId: string, trigger: Affected["trigger"]) =>
  [date, entryId, trigger].join("|");

function weatherTrigger(
  entry: StoredEntry,
  date: string,
  forecast: Forecast | null,
): "severe" | "rain" | null {
  const hours = hoursDuring(forecast?.days[date] ?? [], entry);
  if (hours.some(isSevere)) return "severe";
  return hours.some(isWet) ? "rain" : null;
}

/** Looks up only the stops that may have a problem, and leaves out the rest. */
async function withSuspectStops(
  { days, location, ...rest }: TripListing,
  notified: string[],
  forecast: Forecast | null,
  today: string,
): Promise<Trip> {
  const suspects = days.map(({ date, entries }) => {
    const daysAhead = tripLength(today, date) - 1;
    if (daysAhead < 1 || daysAhead > DAYS_AHEAD) return [];
    return entries.filter((entry) => {
      if (entry.done) return false;
      if (VENUE_CHECK_DAYS.includes(daysAhead)) return true;
      const trigger = weatherTrigger(entry, date, forecast);
      return !!trigger && !notified.includes(keyOf(date, entry.id, trigger));
    });
  });
  const ids = [...new Set(suspects.flat().map(({ placeId }) => placeId))];
  const found = ids.length ? await placesProvider.details(ids) : [];
  const details = new Map(found.map((place) => [place.id, place]));

  return {
    ...rest,
    location,
    versions: [],
    days: days.map(({ date }, i) => ({
      date,
      festivals: [],
      entries: suspects[i].map(({ placeId, vibe, ...own }) => {
        const place = details.get(placeId);
        return {
          ...own,
          travel: 0,
          place: place
            ? { ...place, vibe }
            : gonePlace({ placeId, vibe }, location),
        };
      }),
    })),
  };
}

/** Leaves out place names: Google's terms don't let us send them on. */
function alertText(trip: Trip, problems: Affected[]): string {
  const lines = problems.map(({ dayIndex, entry, reason }) => {
    const day = `Day ${dayIndex + 1} (${dateLabel(trip.days[dayIndex].date)})`;
    return `- ${day}, ${hhmm(entry.start)}: ${reason}`;
  });
  return [
    `Something may affect your trip "${trip.name}":`,
    lines.join("\n"),
    `Open the trip to see these stops and get suggestions. Nothing changes unless you accept it.\n${requiredEnv("BETTER_AUTH_URL")}/trips/${trip.id}`,
    `Weather data by ${weatherProvider.name}. You turned on emails for this trip. To stop them, open it and untick "Email me about problems".`,
  ].join("\n\n");
}

/** Returns whether an email was sent. */
async function checkTrip(
  db: Database,
  { trip: stored, email, notified }: WatchedTrip,
  now: number,
): Promise<boolean> {
  const { location } = stored;
  // Venues can still be checked without a forecast. The provider has reported the failure.
  const forecast = await weatherProvider.forecast(location).catch(() => null);
  const today = dateAt(now, {
    timeZone: forecast?.timeZone,
    lng: location.lng,
  });
  const trip = await withSuspectStops(stored, notified, forecast, today);
  const keyFor = ({ dayIndex, entry, trigger }: Affected) =>
    keyOf(trip.days[dayIndex].date, entry.id, trigger);
  const problems = findAffected(trip, forecast, today).filter(
    (problem) =>
      // The traveller already knows about a place they marked as closed.
      !problem.entry.reportedClosed && !notified.includes(keyFor(problem)),
  );
  if (!problems.length) return false;

  await sendEmail({
    to: email,
    subject: `Check your trip: ${trip.name.replace(/\s+/g, " ")}`,
    text: alertText(trip, problems),
  });
  await rememberNotified(db, trip.id, [
    ...notified.filter((key) => key >= today),
    ...problems.map(keyFor),
  ]);
  return true;
}

/** Checks every trip that is due. One that fails doesn't stop the others. */
export async function checkTrips(
  db: Database,
  now = Date.now(),
): Promise<CheckSummary> {
  const utcToday = new Date(now).toISOString().slice(0, 10);
  const watched = await dueTrips(db, {
    // A day wider on both sides, for places where it is already tomorrow or still yesterday.
    from: addDays(utcToday, -1),
    to: addDays(utcToday, DAYS_AHEAD + 1),
    limit: MAX_TRIPS_PER_RUN,
  });
  if (watched.length === MAX_TRIPS_PER_RUN)
    reportError(new Error("Too many trips for one background check"));

  const summary: CheckSummary = { checked: 0, emailed: 0, failed: 0 };
  async function check(item: WatchedTrip) {
    try {
      if (!(await claimTrip(db, item.trip.id))) return;
      summary.checked++;
      if (await checkTrip(db, item, now)) summary.emailed++;
    } catch (error) {
      summary.failed++;
      reportError(error);
    }
  }
  for (let i = 0; i < watched.length; i += TRIPS_AT_ONCE)
    await Promise.all(watched.slice(i, i + TRIPS_AT_ONCE).map(check));
  return summary;
}
