import { useRouter } from "next/navigation";
import { useLibrary } from "@/components/LibraryProvider";
import { toNewTrip } from "@/lib/storedTrip";
import type { Trip } from "@/lib/types";

/** Returns a function that stores a new trip and opens it. It rejects when the trip can't be stored. */
export function useOpenTrip() {
  const router = useRouter();
  const { addTrip } = useLibrary();
  return async (trip: Trip): Promise<void> => {
    await addTrip(toNewTrip(trip));
    router.push(`/trips/${trip.id}`);
  };
}
