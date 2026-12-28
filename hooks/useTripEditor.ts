import { moveEntry, reflowChanged, updateDay } from "@/lib/engine/edit";
import { newEntry, type TravelTime } from "@/lib/engine/schedule";
import { moveItem } from "@/lib/list";
import type { Entry, Place, Trip, TripDay } from "@/lib/types";

const AFFECTS_TIMES: (keyof Entry)[] = ["dur", "lockedAt", "done"];

/** Edits to a trip. Each one re-times the days it touches and saves at once. */
export function useTripEditor(
  trip: Trip,
  travel: TravelTime,
  save: (trip: Trip) => void,
) {
  const saveDays = (days: TripDay[]) =>
    save({ ...trip, days: reflowChanged(trip.days, days, travel) });
  const saveDay = (dayIndex: number, update: (entries: Entry[]) => Entry[]) =>
    saveDays(updateDay(trip.days, dayIndex, update));

  return {
    addPlace: (dayIndex: number, place: Place) =>
      saveDay(dayIndex, (entries) => [...entries, newEntry(place)]),
    removeEntry: (dayIndex: number, entryId: string) =>
      saveDay(dayIndex, (entries) =>
        entries.filter((entry) => entry.id !== entryId),
      ),
    patchEntry: (dayIndex: number, entryId: string, patch: Partial<Entry>) => {
      const days = updateDay(trip.days, dayIndex, (entries) =>
        entries.map((entry) =>
          entry.id === entryId ? { ...entry, ...patch } : entry,
        ),
      );
      if (AFFECTS_TIMES.some((field) => field in patch)) saveDays(days);
      else save({ ...trip, days });
    },
    shiftEntry: (dayIndex: number, entryId: string, offset: number) =>
      saveDay(dayIndex, (entries) =>
        moveItem(
          entries,
          entries.findIndex((entry) => entry.id === entryId),
          offset,
        ),
      ),
    moveEntry: (entryId: string, toDay: number, beforeId?: string) => {
      const days = moveEntry(trip.days, entryId, toDay, beforeId);
      if (days !== trip.days) saveDays(days);
    },
  };
}
export type TripEditor = ReturnType<typeof useTripEditor>;
