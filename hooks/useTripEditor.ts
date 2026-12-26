import { useState } from "react";
import { moveEntry, reflowDays, updateDay } from "@/lib/engine/edit";
import { newEntry } from "@/lib/engine/schedule";
import { moveItem } from "@/lib/list";
import { saveTrip, type SaveResult } from "@/lib/store";
import type { Entry, Place, Trip, TripDay } from "@/lib/types";

/** Edits to a stored trip. Each one re-times the days and saves at once. */
export function useTripEditor(trip: Trip) {
  const [saveResult, setSaveResult] = useState<SaveResult>("saved");

  function save(next: Trip): boolean {
    const result = saveTrip(next);
    setSaveResult(result);
    return result === "saved";
  }
  const saveDays = (days: TripDay[]) =>
    save({ ...trip, days: reflowDays(days) });
  const saveDay = (dayIndex: number, update: (entries: Entry[]) => Entry[]) =>
    saveDays(updateDay(trip.days, dayIndex, update));

  return {
    saveResult,
    save,
    addPlace: (dayIndex: number, place: Place) =>
      saveDay(dayIndex, (entries) => [...entries, newEntry(place)]),
    removeEntry: (dayIndex: number, entryId: string) =>
      saveDay(dayIndex, (entries) =>
        entries.filter((entry) => entry.id !== entryId),
      ),
    patchEntry: (dayIndex: number, entryId: string, patch: Partial<Entry>) =>
      saveDay(dayIndex, (entries) =>
        entries.map((entry) =>
          entry.id === entryId ? { ...entry, ...patch } : entry,
        ),
      ),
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
