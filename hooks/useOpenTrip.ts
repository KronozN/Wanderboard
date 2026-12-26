import { useRouter } from "next/navigation";
import { addTrip } from "@/lib/store";
import type { Trip } from "@/lib/types";

export const NOT_STORED =
  "Your browser would not store the trip. Free up site storage or leave private browsing, then try again.";

/** Returns a function that stores a new trip and opens it, or returns false if it can't be stored. */
export function useOpenTrip() {
  const router = useRouter();
  return (trip: Trip): boolean => {
    if (!addTrip(trip)) return false;
    router.push(`/trips/${trip.id}`);
    return true;
  };
}
