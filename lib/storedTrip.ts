import { z } from "zod";
import { STYLES, type Style } from "./cost";
import { isIsoDate, MINUTES_PER_DAY } from "./engine/time";
import { MAX_TRAVELLERS, MAX_TRIP_DAYS } from "./parseQuery";
import { VIBES, type Trip, type TripDay } from "./types";

// The shape of a trip in the database. Google's terms allow place IDs to be stored, but not names, ratings, hours or
// photos, so an entry holds an ID and the traveller's own data. Unknown fields are dropped when a trip is checked.

export const placeIdSchema = z.string().regex(/^[\w-]{1,300}$/);
const minutes = z.number().int().min(0).max(MINUTES_PER_DAY);

const entrySchema = z.object({
  id: z.uuid(),
  placeId: placeIdSchema,
  /** The search that found the place, which is ours and not Google's. */
  vibe: z.enum(VIBES),
  start: z.number().int().min(0),
  dur: minutes,
  travel: z.number().int().min(0),
  lockedAt: minutes.optional(),
  booking: z.string().max(80).optional(),
  notes: z.string().max(1000).optional(),
  done: z.boolean().optional(),
  reportedClosed: z.boolean().optional(),
});
const daySchema = z.object({
  date: z.string().refine(isIsoDate),
  entries: z.array(entrySchema).max(30),
});

export const storedTripSchema = z.object({
  name: z.string().trim().min(1).max(120),
  location: z.object({
    id: z.string().max(60),
    label: z.string().min(1).max(300),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    country: z.string().max(80),
  }),
  radius: z.number().min(1).max(50),
  style: z.enum(STYLES as [Style, ...Style[]]),
  pace: z.enum(["relaxed", "balanced", "intensive"]),
  vibes: z.array(z.enum(VIBES)).max(VIBES.length),
  wheelchair: z.boolean(),
  travellers: z.number().int().min(1).max(MAX_TRAVELLERS),
  budget: z.number().positive().max(10_000_000).optional(),
  planNotes: z.array(z.string().max(300)).max(20).optional(),
  days: z.array(daySchema).min(1).max(MAX_TRIP_DAYS),
});

export type StoredTrip = z.infer<typeof storedTripSchema>;
export type StoredDay = z.infer<typeof daySchema>;

const toStoredDay = ({ date, entries }: TripDay): StoredDay => ({
  date,
  entries: entries.map(({ place, ...own }) => ({
    ...own,
    placeId: place.id,
    vibe: place.vibe,
  })),
});

/** Leaves out place details and festivals, which are looked up again when the trip is opened. */
export const toStoredTrip = (trip: Trip): StoredTrip =>
  storedTripSchema.parse({ ...trip, days: trip.days.map(toStoredDay) });
