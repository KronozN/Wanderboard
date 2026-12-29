import { useLibrary } from "@/components/LibraryProvider";
import type { Place } from "@/lib/types";

/** What an answer changes. Meals have their own slot, so liking one says nothing about other kinds of place. */
function effect({ vibe }: Place, liked: boolean): string {
  if (!liked)
    return "We'll leave it out of your next plans. This plan stays as it is.";
  return vibe === "food"
    ? "Your next plans will favour it."
    : `Your next plans will favour it, and ${vibe} places in general.`;
}

/** Asks whether a place suits the traveller. Pressing the same answer again takes it back. */
export default function StopFeedback({ place }: { place: Place }) {
  const { library, setFeedback } = useLibrary();
  if (!library) return null;
  const given = library.feedback.find(
    ({ placeId }) => placeId === place.id,
  )?.liked;
  const answer = (liked: boolean) =>
    setFeedback(place, given === liked ? null : liked);
  return (
    <>
      <div
        className="row feedback"
        role="group"
        aria-label={`Your feedback on ${place.name}`}
      >
        <button aria-pressed={given === true} onClick={() => answer(true)}>
          Good for me
        </button>
        <button aria-pressed={given === false} onClick={() => answer(false)}>
          Not for me
        </button>
      </div>
      <div className="muted" role="status">
        {given !== undefined && effect(place, given)}
      </div>
    </>
  );
}
