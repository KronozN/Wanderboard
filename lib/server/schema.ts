import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { Style } from "../cost";
import type { Coordinates } from "../geo";
import type { StoredDay } from "../storedTrip";
import type { Pace, Vibe } from "../types";

// After changing this file, run `pnpm db:generate` and commit the new file in drizzle/.
// Row-level security is on with no policies: only this app's own connection can read the tables. Without it,
// Supabase would serve them through its public API.

const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = moment("created_at").notNull().defaultNow();
const updatedAt = moment("updated_at").notNull().defaultNow();

/** Bytes before the longitude: byte order (1), geometry type (4) and coordinate system (4). */
const EWKB_HEADER_BYTES = 9;

/**
 * A PostGIS point on the globe, so distances come out in metres.
 * `pnpm db:generate` wrongly puts quotes around this type: remove them from the new migration.
 */
const position = customType<{ data: Coordinates; driverData: string }>({
  dataType: () => "geography(Point, 4326)",
  toDriver: ({ lat, lng }) => `SRID=4326;POINT(${lng} ${lat})`,
  fromDriver(hex) {
    const bytes = Buffer.from(hex, "hex");
    return {
      lng: bytes.readDoubleLE(EWKB_HEADER_BYTES),
      lat: bytes.readDoubleLE(EWKB_HEADER_BYTES + 8),
    };
  },
});

// Better Auth decides the columns of the next five tables.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt,
  updatedAt,
}).enableRLS();

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    expiresAt: moment("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: userId(),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.userId)],
).enableRLS();

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: userId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: moment("access_token_expires_at"),
    refreshTokenExpiresAt: moment("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.userId)],
).enableRLS();

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: moment("expires_at").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.identifier)],
).enableRLS();

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
}).enableRLS();

export const trip = pgTable(
  "trip",
  {
    id: uuid("id").primaryKey(),
    userId: userId(),
    name: text("name").notNull(),
    locationId: text("location_id").notNull(),
    locationLabel: text("location_label").notNull(),
    country: text("country").notNull(),
    position: position("position").notNull(),
    radius: real("radius_km").notNull(),
    style: text("style").$type<Style>().notNull(),
    pace: text("pace").$type<Pace>().notNull(),
    vibes: text("vibes").array().$type<Vibe[]>().notNull(),
    wheelchair: boolean("wheelchair").notNull(),
    travellers: integer("travellers").notNull(),
    /** US$ per person, for the whole trip. */
    budget: doublePrecision("budget"),
    planNotes: text("plan_notes").array(),
    days: jsonb("days").$type<StoredDay[]>().notNull(),
    /** Goes up by one on every save. A save must name the revision it started from. */
    rev: integer("rev").notNull().default(1),
    createdAt,
    updatedAt,
  },
  (table) => [
    index().on(table.userId, table.updatedAt),
    check("trip_travellers_positive", sql`${table.travellers} > 0`),
  ],
).enableRLS();

/** A trip's days as they were before an accepted change or a restore. */
export const tripVersion = pgTable(
  "trip_version",
  {
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    /** The trip's revision when it had these days. */
    rev: integer("rev").notNull(),
    label: text("label").notNull(),
    days: jsonb("days").$type<StoredDay[]>().notNull(),
    createdAt,
  },
  (table) => [primaryKey({ columns: [table.tripId, table.rev] })],
).enableRLS();

/** Trips whose owner asked for emails about problems. Turning them off deletes the row. */
export const tripAlert = pgTable("trip_alert", {
  tripId: uuid("trip_id")
    .primaryKey()
    .references(() => trip.id, { onDelete: "cascade" }),
  checkedAt: moment("checked_at"),
  /** Problems already emailed, so that each one is sent once. */
  notified: text("notified").array().notNull().default([]),
  createdAt,
}).enableRLS();

/** Trips that anyone with the link can view. Turning the link off deletes the row. */
export const tripShare = pgTable("trip_share", {
  tripId: uuid("trip_id")
    .primaryKey()
    .references(() => trip.id, { onDelete: "cascade" }),
  /** The secret part of the link. Kept readable, so that its owner can copy it again. */
  token: text("token").notNull().unique(),
  createdAt,
}).enableRLS();

export const savedPlace = pgTable(
  "saved_place",
  {
    userId: userId(),
    placeId: text("place_id").notNull(),
    vibe: text("vibe").$type<Vibe>().notNull(),
    /** The destination it was found under. */
    whereLabel: text("where_label").notNull(),
    createdAt,
  },
  (table) => [primaryKey({ columns: [table.userId, table.placeId] })],
).enableRLS();

/** Whether places suited a traveller, to plan their next trips better. Never combined with other travellers' answers. */
export const placeFeedback = pgTable(
  "place_feedback",
  {
    userId: userId(),
    placeId: text("place_id").notNull(),
    vibe: text("vibe").$type<Vibe>().notNull(),
    liked: boolean("liked").notNull(),
    createdAt,
  },
  (table) => [primaryKey({ columns: [table.userId, table.placeId] })],
).enableRLS();

/** How many requests billed services got each day (UTC). Says nothing about who made them. */
export const providerUsage = pgTable(
  "provider_usage",
  {
    service: text("service").notNull(),
    day: date("day").notNull(),
    used: integer("used").notNull(),
  },
  (table) => [primaryKey({ columns: [table.service, table.day] })],
).enableRLS();
