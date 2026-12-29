import { accountBackend } from "./accountBackend";
import { localBackend, localTripsToMove } from "./localBackend";

/** Moves this browser's trips, saved places and feedback into the account. Each one leaves the browser only once the account has it. */
export async function moveToAccount(): Promise<void> {
  // Oldest first, so that the account lists them in the same order.
  for (const trip of localTripsToMove().reverse()) {
    await accountBackend.createTrip(trip);
    await localBackend.deleteTrip(trip.id);
  }
  const { saved, feedback } = await localBackend.load();
  for (const place of saved.reverse()) {
    await accountBackend.savePlace(place);
    await localBackend.unsavePlace(place.placeId);
  }
  for (const answer of feedback.reverse()) {
    await accountBackend.giveFeedback(answer);
    await localBackend.removeFeedback(answer.placeId);
  }
}
