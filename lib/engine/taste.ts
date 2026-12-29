import { plural } from "../format";
import type { PlaceFeedback } from "../storedTrip";
import { VIBES, type Place, type Vibe } from "../types";

/** What a traveller's feedback says about places they haven't seen yet. */
export interface Taste {
  liked: Set<string>;
  disliked: Set<string>;
  /** Each vibe's share of the stops: 1 is an even share. Never 0, so no kind of place disappears. */
  vibeWeight: Record<Vibe, number>;
}

/** The most a vibe's share can grow or shrink. */
const MAX_SHIFT = 0.6;
/** Feedback on this many places moves a share halfway, so a single answer changes little. */
const HALFWAY_ANSWERS = 4;

function weightOf(answers: PlaceFeedback[]): number {
  const likes = answers.filter(({ liked }) => liked).length;
  const dislikes = answers.length - likes;
  return (
    1 + (MAX_SHIFT * (likes - dislikes)) / (answers.length + HALFWAY_ANSWERS)
  );
}

export function tasteFrom(feedback: PlaceFeedback[]): Taste {
  const idsWhere = (wanted: boolean) =>
    new Set(
      feedback
        .filter(({ liked }) => liked === wanted)
        .map(({ placeId }) => placeId),
    );
  return {
    liked: idsWhere(true),
    disliked: idsWhere(false),
    vibeWeight: Object.fromEntries(
      VIBES.map((vibe) => [
        vibe,
        weightOf(feedback.filter((answer) => answer.vibe === vibe)),
      ]),
    ) as Record<Vibe, number>,
  };
}

/** Tells the traveller how their feedback counted in a plan made from these places. */
export function tasteNotes(
  feedback: PlaceFeedback[],
  places: Place[],
  chosenVibes: Vibe[],
): string[] {
  const { liked, disliked, vibeWeight } = tasteFrom(feedback);
  const vibes = chosenVibes.length ? chosenVibes : VIBES;
  const countIn = (ids: Set<string>) =>
    places.filter(({ id, vibe }) => ids.has(id) && vibes.includes(vibe)).length;
  const leftOut = countIn(disliked);
  const favoured = countIn(liked);
  // Meals have their own slot each day, so only the other vibes compete for room.
  const competing = vibes.filter((vibe) => vibe !== "food");
  const preferred = competing.filter((vibe) => vibeWeight[vibe] > 1);
  return [
    ...(leftOut
      ? [`Left out ${plural(leftOut, "place")} you marked "Not for me".`]
      : []),
    ...(favoured
      ? [`Favoured ${plural(favoured, "place")} you marked "Good for me".`]
      : []),
    ...(preferred.length && competing.length > 1
      ? [`Leans towards ${preferred.join(" and ")}, from your feedback.`]
      : []),
  ];
}
