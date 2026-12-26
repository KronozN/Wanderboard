import { and, count, desc, eq, lt, sql } from "drizzle-orm";
import { PublicError } from "../errors";
import type { StoredDay, StoredTrip } from "../storedTrip";
import type { Database } from "./db";
import { trip, tripVersion, user } from "./schema";

// Every function takes the signed-in user's id and only ever touches that user's trips. Someone else's trip looks the
// same as one that doesn't exist.

const MAX_TRIPS = 200;
/** Older versions are dropped. */
const MAX_VERSIONS = 50;
const RESTORE_LABEL = "Before restoring an earlier plan";

type Row = typeof trip.$inferSelect;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface AccountTrip extends StoredTrip {
  id: string;
  rev: number;
  updatedAt: string;
}
export interface VersionSummary {
  rev: number;
  label: string;
  at: string;
}

function toRow(stored: StoredTrip) {
  const { location, budget, planNotes, ...rest } = stored;
  return {
    ...rest,
    // Named even when empty, so that saving can clear them.
    budget: budget ?? null,
    planNotes: planNotes ?? null,
    locationId: location.id,
    locationLabel: location.label,
    country: location.country,
    position: { lat: location.lat, lng: location.lng },
  };
}

function fromRow(row: Row): AccountTrip {
  const { locationId, locationLabel, country, position } = row;
  return {
    id: row.id,
    rev: row.rev,
    updatedAt: row.updatedAt.toISOString(),
    name: row.name,
    location: {
      id: locationId,
      label: locationLabel,
      country,
      ...position,
    },
    radius: row.radius,
    style: row.style,
    pace: row.pace,
    vibes: row.vibes,
    wheelchair: row.wheelchair,
    travellers: row.travellers,
    budget: row.budget ?? undefined,
    planNotes: row.planNotes ?? undefined,
    days: row.days,
  };
}

const isOwnTrip = (userId: string, id: string) =>
  and(eq(trip.id, id), eq(trip.userId, userId));
const notFound = () => new PublicError("Trip not found", 404);

export async function listTrips(
  db: Database,
  userId: string,
): Promise<AccountTrip[]> {
  const rows = await db
    .select()
    .from(trip)
    .where(eq(trip.userId, userId))
    .orderBy(desc(trip.updatedAt));
  return rows.map(fromRow);
}

export async function getTrip(
  db: Database,
  userId: string,
  id: string,
): Promise<{ trip: AccountTrip; versions: VersionSummary[] }> {
  const [row] = await db.select().from(trip).where(isOwnTrip(userId, id));
  if (!row) throw notFound();
  const versions = await db
    .select({
      rev: tripVersion.rev,
      label: tripVersion.label,
      at: tripVersion.createdAt,
    })
    .from(tripVersion)
    .where(eq(tripVersion.tripId, id))
    .orderBy(desc(tripVersion.rev));
  return {
    trip: fromRow(row),
    versions: versions.map(({ at, ...version }) => ({
      ...version,
      at: at.toISOString(),
    })),
  };
}

/** The browser chooses the id, so sending the same new trip twice can't make two. */
export async function createTrip(
  db: Database,
  userId: string,
  id: string,
  stored: StoredTrip,
): Promise<AccountTrip> {
  return db.transaction(async (tx) => {
    // Locking the user makes simultaneous requests count one after the other.
    await tx.select().from(user).where(eq(user.id, userId)).for("update");
    const [{ total }] = await tx
      .select({ total: count() })
      .from(trip)
      .where(eq(trip.userId, userId));
    if (total >= MAX_TRIPS)
      throw new PublicError(
        `You can keep up to ${MAX_TRIPS} trips. Delete one first.`,
        409,
      );
    const [row] = await tx
      .insert(trip)
      .values({ id, userId, ...toRow(stored) })
      .onConflictDoNothing()
      .returning();
    if (!row) throw new PublicError("This trip is already saved", 409);
    return fromRow(row);
  });
}

/** Locks the trip until the transaction ends, and checks that nobody has saved it since `rev`. */
async function lockTrip(
  tx: Transaction,
  userId: string,
  id: string,
  rev: number,
): Promise<Row> {
  const [row] = await tx
    .select()
    .from(trip)
    .where(isOwnTrip(userId, id))
    .for("update");
  if (!row) throw notFound();
  if (row.rev !== rev)
    throw new PublicError("This trip was changed somewhere else", 409);
  return row;
}

async function keepVersion(tx: Transaction, current: Row, label: string) {
  const { id: tripId, rev, days } = current;
  await tx.insert(tripVersion).values({ tripId, rev, label, days });
  const oldestKept = tx
    .select({ rev: tripVersion.rev })
    .from(tripVersion)
    .where(eq(tripVersion.tripId, tripId))
    .orderBy(desc(tripVersion.rev))
    .limit(1)
    .offset(MAX_VERSIONS - 1);
  await tx
    .delete(tripVersion)
    .where(
      and(eq(tripVersion.tripId, tripId), lt(tripVersion.rev, oldestKept)),
    );
}

async function updateLocked(
  tx: Transaction,
  { id }: Row,
  values: Partial<ReturnType<typeof toRow>>,
): Promise<AccountTrip> {
  const [row] = await tx
    .update(trip)
    .set({ ...values, rev: sql`${trip.rev} + 1`, updatedAt: new Date() })
    .where(eq(trip.id, id))
    .returning();
  return fromRow(row);
}

export interface TripUpdate {
  /** The revision the edit started from. */
  rev: number;
  trip: StoredTrip;
  /** Keeps the days being replaced as an earlier version under this label. */
  versionLabel?: string;
}

export async function updateTrip(
  db: Database,
  userId: string,
  id: string,
  { rev, trip: stored, versionLabel }: TripUpdate,
): Promise<AccountTrip> {
  return db.transaction(async (tx) => {
    const current = await lockTrip(tx, userId, id, rev);
    if (versionLabel) await keepVersion(tx, current, versionLabel);
    return updateLocked(tx, current, toRow(stored));
  });
}

/** Puts back an earlier version's days, keeping the current ones as a version. */
export async function restoreTrip(
  db: Database,
  userId: string,
  id: string,
  { rev, versionRev }: { rev: number; versionRev: number },
): Promise<AccountTrip> {
  return db.transaction(async (tx) => {
    const current = await lockTrip(tx, userId, id, rev);
    const days = await versionDays(tx, id, versionRev);
    await keepVersion(tx, current, RESTORE_LABEL);
    return updateLocked(tx, current, { days });
  });
}

async function versionDays(
  tx: Transaction,
  tripId: string,
  rev: number,
): Promise<StoredDay[]> {
  const [version] = await tx
    .select({ days: tripVersion.days })
    .from(tripVersion)
    .where(and(eq(tripVersion.tripId, tripId), eq(tripVersion.rev, rev)));
  if (!version) throw new PublicError("That version is gone", 404);
  return version.days;
}

export async function deleteTrip(
  db: Database,
  userId: string,
  id: string,
): Promise<void> {
  const deleted = await db
    .delete(trip)
    .where(isOwnTrip(userId, id))
    .returning({ id: trip.id });
  if (!deleted.length) throw notFound();
}
