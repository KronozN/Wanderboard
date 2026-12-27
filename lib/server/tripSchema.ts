import { z, type ZodType } from "zod";
import { STYLES, type Style } from "../cost";
import { isIsoDate, MINUTES_PER_DAY } from "../engine/time";
import { MAX_TRAVELLERS, MAX_TRIP_DAYS } from "../parseQuery";
import {
  MAX_VERSIONS,
  PLACE_ID,
  type NewTrip,
  type StoredTrip,
  type TripRestore,
  type TripUpdate,
} from "../storedTrip";
import { VIBES } from "../types";

// Checks what the browser sends. Fields that aren't listed here are dropped, so place details can't slip through.

export const placeIdSchema = z.string().regex(PLACE_ID);
const minutes = z.number().int().min(0).max(MINUTES_PER_DAY);
const rev = z.number().int().min(1);
const label = z.string().min(1).max(120);

const entrySchema = z.object({
  id: z.uuid(),
  placeId: placeIdSchema,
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
const daysSchema = z
  .array(
    z.object({
      date: z.string().refine(isIsoDate),
      entries: z.array(entrySchema).max(30),
    }),
  )
  .min(1)
  .max(MAX_TRIP_DAYS);

const storedTripSchema: ZodType<StoredTrip> = z.object({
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
  days: daysSchema,
});

export const newTripSchema: ZodType<NewTrip> = z
  .object({
    id: z.uuid(),
    rev,
    trip: storedTripSchema,
    versions: z
      .array(z.object({ rev, label, at: z.iso.datetime(), days: daysSchema }))
      .max(MAX_VERSIONS),
  })
  .refine(
    ({ rev, versions }) =>
      versions.every((version) => version.rev < rev) &&
      new Set(versions.map((version) => version.rev)).size === versions.length,
    { path: ["versions"] },
  );

export const tripUpdateSchema: ZodType<TripUpdate> = z.object({
  rev,
  trip: storedTripSchema,
  versionLabel: label.optional(),
});

export const tripRestoreSchema: ZodType<TripRestore> = z.object({
  rev,
  versionRev: rev,
});
