import { useEffect, useState } from "react";
import { moveItem } from "@/lib/list";
import type { Place } from "@/lib/types";

export const MAX_COMPARED = 3;

/** The places picked for side-by-side comparison. Starts over when a new set of places loads. */
export function useCompare(places: Place[]) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => setIds([]), [places]);

  const isFull = ids.length >= MAX_COMPARED;
  const has = (id: string) => ids.includes(id);
  const remove = (id: string) =>
    setIds((current) => current.filter((other) => other !== id));
  const add = (id: string) => {
    // Dropped ids can come from anywhere, so check that the place is one of ours.
    if (isFull || has(id) || !places.some((place) => place.id === id)) return;
    setIds([...ids, id]);
  };

  return {
    items: ids.flatMap((id) => places.find((place) => place.id === id) ?? []),
    isFull,
    has,
    add,
    remove,
    toggle: (id: string) => (has(id) ? remove(id) : add(id)),
    move: (id: string, offset: number) =>
      setIds((current) => moveItem(current, current.indexOf(id), offset)),
    clear: () => setIds([]),
  };
}
