import { and, desc, eq } from "drizzle-orm";
import type { Vibe } from "../types";
import type { Database } from "./db";
import { savedPlace } from "./schema";

const MAX_LISTED = 500;

export interface AccountPlace {
  placeId: string;
  vibe: Vibe;
  where: string;
}

export const listSavedPlaces = (
  db: Database,
  userId: string,
): Promise<AccountPlace[]> =>
  db
    .select({
      placeId: savedPlace.placeId,
      vibe: savedPlace.vibe,
      where: savedPlace.whereLabel,
    })
    .from(savedPlace)
    .where(eq(savedPlace.userId, userId))
    .orderBy(desc(savedPlace.createdAt))
    .limit(MAX_LISTED);

export async function savePlace(
  db: Database,
  userId: string,
  { placeId, vibe, where }: AccountPlace,
): Promise<void> {
  await db
    .insert(savedPlace)
    .values({ userId, placeId, vibe, whereLabel: where })
    .onConflictDoNothing();
}

export async function unsavePlace(
  db: Database,
  userId: string,
  placeId: string,
): Promise<void> {
  await db
    .delete(savedPlace)
    .where(and(eq(savedPlace.userId, userId), eq(savedPlace.placeId, placeId)));
}
