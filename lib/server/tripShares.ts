import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { PublicError } from "../errors";
import type { SharedTrip } from "../sharedTrip";
import type { Database } from "./db";
import { trip, tripShare } from "./schema";
import { fromRow, requireOwnTrip } from "./trips";

/** Far too many possibilities to guess. */
const TOKEN_BYTES = 32;

/** The secret part of a trip's link, or null when it isn't shared. */
export async function getShareToken(
  db: Database,
  userId: string,
  tripId: string,
): Promise<string | null> {
  await requireOwnTrip(db, userId, tripId);
  const [share] = await db
    .select({ token: tripShare.token })
    .from(tripShare)
    .where(eq(tripShare.tripId, tripId));
  return share?.token ?? null;
}

/** Turning sharing off ends the link for good: turning it on again makes a new one. */
export async function setShared(
  db: Database,
  userId: string,
  tripId: string,
  on: boolean,
): Promise<string | null> {
  await requireOwnTrip(db, userId, tripId);
  if (on)
    await db
      .insert(tripShare)
      .values({ tripId, token: randomBytes(TOKEN_BYTES).toString("base64url") })
      .onConflictDoNothing();
  else await db.delete(tripShare).where(eq(tripShare.tripId, tripId));
  return getShareToken(db, userId, tripId);
}

/** What anyone with the link may see. Lists each field, so that a new private one can't slip through. */
export async function getSharedTrip(
  db: Database,
  token: string,
): Promise<SharedTrip> {
  const [row] = await db
    .select({ trip })
    .from(tripShare)
    .innerJoin(trip, eq(trip.id, tripShare.tripId))
    .where(eq(tripShare.token, token));
  if (!row) throw new PublicError("This link doesn't work", 404);
  const { name, location, radius, days } = fromRow(row.trip);
  return {
    name,
    location,
    radius,
    days: days.map(({ date, entries }) => ({
      date,
      entries: entries.map(({ id, placeId, vibe, start, dur }) => ({
        id,
        placeId,
        vibe,
        start,
        dur,
      })),
    })),
  };
}
