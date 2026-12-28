import { PublicError } from "../errors";
import { reportProviderFailure } from "../server/report";

/** One limit for every provider, covering the whole response. */
export const TIMEOUT_MS = 8000;
const LOGGED_CHARACTERS = 500;

/** The provider answered, but with an error status. */
export class UpstreamError extends PublicError {
  constructor(
    service: string,
    public upstreamStatus: number,
  ) {
    super(`${service} returned an error (${upstreamStatus}).`);
  }
}

export interface ProviderResponse<T> {
  body: T;
  /** When the provider sent this. A cached response keeps its original time. */
  fetchedAt: string;
}

function sentAt(response: Response): string {
  const date = new Date(response.headers.get("date") ?? Date.now());
  return date.toISOString();
}

/** Fetches from a provider. Every failure becomes a PublicError that is safe to show. */
async function request<T>(
  service: string,
  url: string,
  init: RequestInit,
  read: (response: Response) => Promise<T>,
): Promise<ProviderResponse<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const reason = (await response.text()).slice(0, LOGGED_CHARACTERS);
      // A place that no longer exists is an answer, not a failure.
      if (response.status !== 404)
        reportProviderFailure(service, `status ${response.status}`, reason);
      throw new UpstreamError(service, response.status);
    }
    return { body: await read(response), fetchedAt: sentAt(response) };
  } catch (error) {
    if (error instanceof PublicError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      reportProviderFailure(service, "timed out");
      throw new PublicError(`${service} took too long to answer.`, 504);
    }
    if (error instanceof SyntaxError) {
      reportProviderFailure(service, "unreadable response");
      throw new PublicError(`${service} sent an unreadable response.`);
    }
    reportProviderFailure(service, "unreachable");
    throw new PublicError(`${service} could not be reached.`);
  }
}

export const requestJson = <T>(
  service: string,
  url: string,
  init: RequestInit = {},
) => request<T>(service, url, init, (response) => response.json());

export const requestBytes = (
  service: string,
  url: string,
  init: RequestInit = {},
) =>
  request(
    service,
    url,
    init,
    async (response) => new Uint8Array(await response.arrayBuffer()),
  );
