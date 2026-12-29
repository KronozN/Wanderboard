import { createCircuitBreaker } from "../circuitBreaker";
import { PublicError } from "../errors";
import { takeFromQuota } from "../server/quota";
import { reportProviderFailure } from "../server/report";

/** One limit for every provider, covering the whole response. */
export const TIMEOUT_MS = 8000;
/** Enough for an answer we saved earlier, but not for a provider that is down. */
const SAVED_ANSWER_TIMEOUT_MS = 1000;
/** An older answer was saved, so it says nothing about the provider now. */
const FRESH_MS = 60 * 1000;
const LOGGED_CHARACTERS = 500;
const TOO_MANY_REQUESTS = 429;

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

const breakers = new Map<string, ReturnType<typeof createCircuitBreaker>>();

function breakerFor(service: string) {
  const breaker = breakers.get(service) ?? createCircuitBreaker();
  breakers.set(service, breaker);
  return breaker;
}

/** False when the provider is up and only this request was wrong. */
const isOutage = (error: unknown) =>
  !(error instanceof UpstreamError) ||
  error.upstreamStatus >= 500 ||
  error.upstreamStatus === TOO_MANY_REQUESTS;

/**
 * Fetches from a provider, within its daily limit. Every failure becomes a PublicError that is safe to show.
 * While the provider is down, only answers that Next may have saved are looked for.
 */
async function request<T>(
  service: string,
  url: string,
  init: RequestInit,
  read: (response: Response) => Promise<T>,
): Promise<ProviderResponse<T>> {
  const breaker = breakerFor(service);
  const isDown = breaker.isOpen();
  const downError = new PublicError(
    `${service} isn't answering right now. Try again in a minute.`,
    503,
  );
  const mayBeSaved = !!init.next;
  if (isDown && !mayBeSaved) throw downError;
  await takeFromQuota(service);

  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(
        isDown ? SAVED_ANSWER_TIMEOUT_MS : TIMEOUT_MS,
      ),
    });
    if (!response.ok) {
      const reason = (await response.text()).slice(0, LOGGED_CHARACTERS);
      // A place that no longer exists is an answer, not a failure.
      if (response.status !== 404)
        reportProviderFailure(service, `status ${response.status}`, reason);
      throw new UpstreamError(service, response.status);
    }
    const body = await read(response);
    const fetchedAt = sentAt(response);
    if (!mayBeSaved || Date.now() - Date.parse(fetchedAt) < FRESH_MS)
      breaker.succeeded();
    return { body, fetchedAt };
  } catch (error) {
    if (!isOutage(error)) breaker.succeeded();
    else if (isDown) throw downError;
    else breaker.failed();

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
