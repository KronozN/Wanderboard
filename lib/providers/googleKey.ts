import { PublicError } from "../errors";
import { reportProviderFailure } from "../server/report";

/** One key for every Google service. */
export function googleKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (key) return key;
  reportProviderFailure(
    "Google",
    "no key is set",
    "Add GOOGLE_PLACES_API_KEY to .env.local, or to the host's settings and redeploy.",
  );
  throw new PublicError(
    "Places aren't available right now. Try again later.",
    503,
  );
}
