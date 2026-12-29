import { and, desc, eq } from "drizzle-orm";
import type { PlaceFeedback } from "../storedTrip";
import type { Database } from "./db";
import { placeFeedback } from "./schema";

const MAX_LISTED = 500;

export const listFeedback = (
  db: Database,
  userId: string,
): Promise<PlaceFeedback[]> =>
  db
    .select({
      placeId: placeFeedback.placeId,
      vibe: placeFeedback.vibe,
      liked: placeFeedback.liked,
    })
    .from(placeFeedback)
    .where(eq(placeFeedback.userId, userId))
    .orderBy(desc(placeFeedback.createdAt))
    .limit(MAX_LISTED);

/** Replaces any earlier answer about the same place. */
export async function giveFeedback(
  db: Database,
  userId: string,
  { placeId, vibe, liked }: PlaceFeedback,
): Promise<void> {
  await db
    .insert(placeFeedback)
    .values({ userId, placeId, vibe, liked })
    .onConflictDoUpdate({
      target: [placeFeedback.userId, placeFeedback.placeId],
      set: { liked },
    });
}

export async function removeFeedback(
  db: Database,
  userId: string,
  placeId: string,
): Promise<void> {
  await db
    .delete(placeFeedback)
    .where(
      and(eq(placeFeedback.userId, userId), eq(placeFeedback.placeId, placeId)),
    );
}

export async function clearFeedback(
  db: Database,
  userId: string,
): Promise<void> {
  await db.delete(placeFeedback).where(eq(placeFeedback.userId, userId));
}
