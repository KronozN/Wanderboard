import { PublicError } from "../errors";

/** One key for every Google service. */
export function googleKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key)
    throw new PublicError(
      "GOOGLE_PLACES_API_KEY is not set. Enable Places API (New) in Google Cloud and add the key to .env.local.",
      503,
    );
  return key;
}
