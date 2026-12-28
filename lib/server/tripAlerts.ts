import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { TripListing } from "../storedTrip";
import type { Database } from "./db";
import { trip, tripAlert, user } from "./schema";
import { fromRow, isOwnTrip, notFound } from "./trips";

// Which trips the background check looks at, and what their owners were told.

/** The schedule can start twice, or run late. A trip isn't checked again within this time. */
const MIN_HOURS_BETWEEN_CHECKS = 12;

export interface WatchedTrip {
  trip: TripListing;
  email: string;
  /** Keys of the problems already emailed. */
  notified: string[];
}

async function requireOwnTrip(db: Database, userId: string, id: string) {
  const [own] = await db
    .select({ id: trip.id })
    .from(trip)
    .where(isOwnTrip(userId, id));
  if (!own) throw notFound();
}

export async function hasAlerts(
  db: Database,
  userId: string,
  tripId: string,
): Promise<boolean> {
  await requireOwnTrip(db, userId, tripId);
  const rows = await db
    .select({ id: tripAlert.tripId })
    .from(tripAlert)
    .where(eq(tripAlert.tripId, tripId));
  return rows.length > 0;
}

export async function setAlerts(
  db: Database,
  userId: string,
  tripId: string,
  on: boolean,
): Promise<void> {
  await requireOwnTrip(db, userId, tripId);
  if (on) await db.insert(tripAlert).values({ tripId }).onConflictDoNothing();
  else await db.delete(tripAlert).where(eq(tripAlert.tripId, tripId));
}

const isDue = () =>
  or(
    isNull(tripAlert.checkedAt),
    lt(
      tripAlert.checkedAt,
      sql`now() - make_interval(hours => ${MIN_HOURS_BETWEEN_CHECKS})`,
    ),
  );

/** Trips with a day from `from` to `to`, the longest unchecked first. */
export async function dueTrips(
  db: Database,
  { from, to, limit }: { from: string; to: string; limit: number },
): Promise<WatchedTrip[]> {
  const rows = await db
    .select({ trip, email: user.email, notified: tripAlert.notified })
    .from(tripAlert)
    .innerJoin(trip, eq(trip.id, tripAlert.tripId))
    .innerJoin(user, eq(user.id, trip.userId))
    .where(
      and(
        isDue(),
        sql`${trip.days}->-1->>'date' >= ${from}`,
        sql`${trip.days}->0->>'date' <= ${to}`,
      ),
    )
    .orderBy(sql`${asc(tripAlert.checkedAt)} nulls first`)
    .limit(limit);
  return rows.map((row) => ({ ...row, trip: fromRow(row.trip) }));
}

/** False when another run has just taken this trip, or its emails were turned off. */
export async function claimTrip(
  db: Database,
  tripId: string,
): Promise<boolean> {
  const claimed = await db
    .update(tripAlert)
    .set({ checkedAt: sql`now()` })
    .where(and(eq(tripAlert.tripId, tripId), isDue()))
    .returning({ id: tripAlert.tripId });
  return claimed.length > 0;
}

export async function rememberNotified(
  db: Database,
  tripId: string,
  notified: string[],
): Promise<void> {
  await db
    .update(tripAlert)
    .set({ notified })
    .where(eq(tripAlert.tripId, tripId));
}
