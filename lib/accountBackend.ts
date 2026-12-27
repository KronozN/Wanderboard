import { ConflictError, type Backend } from "./backend";
import { RequestError, requestJSON } from "./client";
import type { SavedPlace, SavedTrip, TripListing } from "./storedTrip";

const tripUrl = (id: string) => `/api/trips/${id}`;
const placeUrl = (placeId: string) => `/api/saved/${placeId}`;

/** Runs an edit that the server refuses with 409 when the trip has changed. */
async function editTrip(
  method: "PUT" | "POST",
  url: string,
  body: unknown,
): Promise<TripListing> {
  try {
    return await requestJSON<TripListing>(url, { method, body });
  } catch (error) {
    if (error instanceof RequestError && error.status === 409)
      throw new ConflictError();
    throw error;
  }
}

export const accountBackend: Backend = {
  async load() {
    const [trips, saved] = await Promise.all([
      requestJSON<TripListing[]>("/api/trips"),
      requestJSON<SavedPlace[]>("/api/saved"),
    ]);
    return { trips, saved };
  },
  async getTrip(id) {
    try {
      return await requestJSON<SavedTrip>(tripUrl(id));
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) return null;
      throw error;
    }
  },
  async createTrip(trip) {
    await requestJSON("/api/trips", { method: "POST", body: trip });
  },
  updateTrip: async (id, update) =>
    (await editTrip("PUT", tripUrl(id), update)).rev,
  async restoreTrip(id, restore) {
    await editTrip("POST", `${tripUrl(id)}/restore`, restore);
  },
  async deleteTrip(id) {
    await requestJSON(tripUrl(id), { method: "DELETE" });
  },
  async savePlace({ placeId, ...details }) {
    await requestJSON(placeUrl(placeId), { method: "PUT", body: details });
  },
  async unsavePlace(placeId) {
    await requestJSON(placeUrl(placeId), { method: "DELETE" });
  },
};
