import { ConflictError, type Backend } from "./backend";
import { RequestError, requestJSON } from "./client";
import type {
  PlaceFeedback,
  SavedPlace,
  SavedTrip,
  TripListing,
} from "./storedTrip";

const tripUrl = (id: string) => `/api/trips/${id}`;
const placeUrl = (placeId: string) => `/api/saved/${placeId}`;
const feedbackUrl = (placeId: string) => `/api/feedback/${placeId}`;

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
    const [trips, saved, feedback] = await Promise.all([
      requestJSON<TripListing[]>("/api/trips"),
      requestJSON<SavedPlace[]>("/api/saved"),
      requestJSON<PlaceFeedback[]>("/api/feedback"),
    ]);
    return { trips, saved, feedback };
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
  async giveFeedback({ placeId, ...answer }) {
    await requestJSON(feedbackUrl(placeId), { method: "PUT", body: answer });
  },
  async removeFeedback(placeId) {
    await requestJSON(feedbackUrl(placeId), { method: "DELETE" });
  },
  async clearFeedback() {
    await requestJSON("/api/feedback", { method: "DELETE" });
  },
};
