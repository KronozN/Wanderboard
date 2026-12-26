import type { DragEvent } from "react";

/** Data types that tell our own drags apart from anything else dragged over the page. */
export const PLACE_DRAG = "text/place";
export const ENTRY_DRAG = "text/entry";

export function startDrag(
  event: DragEvent,
  type: string,
  id: string,
  effect: "copy" | "move",
) {
  event.dataTransfer.setData(type, id);
  event.dataTransfer.effectAllowed = effect;
}

export const isDragging = (event: DragEvent, type: string) =>
  event.dataTransfer.types.includes(type);

/** Props that let an element accept a dropped itinerary entry. */
export const entryDropTarget = (onDropEntry: (entryId: string) => void) => ({
  onDragOver: (event: DragEvent) => {
    if (isDragging(event, ENTRY_DRAG)) event.preventDefault();
  },
  onDrop: (event: DragEvent) => {
    event.preventDefault();
    onDropEntry(event.dataTransfer.getData(ENTRY_DRAG));
  },
});
