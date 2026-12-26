import { ProviderError } from "./types";

/** One limit for every provider, covering the whole response. */
export const TIMEOUT_MS = 8000;
const LOGGED_CHARACTERS = 500;

export interface ProviderResponse<T> {
  body: T;
  /** When the provider sent this. A cached response keeps its original time. */
  fetchedAt: string;
}

function sentAt(response: Response): string {
  const date = new Date(response.headers.get("date") ?? Date.now());
  return date.toISOString();
}

/** Fetches JSON from a provider. Every failure becomes a ProviderError that is safe to show. */
export async function requestJson<T>(
  service: string,
  url: string,
  init: RequestInit = {},
): Promise<ProviderResponse<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      // The reason can name our account, so it goes to the log only.
      const reason = (await response.text()).slice(0, LOGGED_CHARACTERS);
      console.error(`${service} returned ${response.status}: ${reason}`);
      throw new ProviderError(
        `${service} returned an error (${response.status}).`,
      );
    }
    return { body: await response.json(), fetchedAt: sentAt(response) };
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (error instanceof Error && error.name === "TimeoutError")
      throw new ProviderError(`${service} took too long to answer.`, 504);
    if (error instanceof SyntaxError)
      throw new ProviderError(`${service} sent an unreadable response.`);
    throw new ProviderError(`${service} could not be reached.`);
  }
}
