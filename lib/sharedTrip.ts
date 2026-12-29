import { requestJSON } from "./client";
import type { StoredTrip } from "./storedTrip";

/** A trip as people with its link see it. The traveller's notes, bookings, budget, group and needs are left out. */
export type SharedTrip = Pick<
  StoredTrip,
  "name" | "location" | "radius" | "days"
>;

/** Anyone who has the link can open the trip, so it is taken out of statistics and error reports. */
export const withoutShareToken = (url: string) =>
  url.replace(/\/shared\/[^/?#]+/, "/shared/[token]");

export const sharedTripUrl = (token: string) =>
  `${window.location.origin}/shared/${token}`;

export const fetchSharedTrip = (token: string) =>
  requestJSON<SharedTrip>(`/api/shared/${encodeURIComponent(token)}`);

interface Share {
  /** null when the trip isn't shared. */
  token: string | null;
}
const shareUrl = (tripId: string) => `/api/trips/${tripId}/share`;

export const fetchShareToken = async (tripId: string) =>
  (await requestJSON<Share>(shareUrl(tripId))).token;

export const setTripShared = async (tripId: string, on: boolean) =>
  (await requestJSON<Share>(shareUrl(tripId), { method: "PUT", body: { on } }))
    .token;
