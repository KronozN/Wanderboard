/** Failures in a row before a provider counts as down. */
const FAILURES_TO_OPEN = 5;
const RETRY_MS = 30 * 1000;

/**
 * Notices when a provider is down, so that travellers get an answer at once instead of waiting for a timeout each time.
 * Every 30 seconds one request goes through to see whether it is back. Each server process finds out for itself.
 */
export function createCircuitBreaker(now: () => number = Date.now) {
  let failures = 0;
  let retryAt = 0;

  return {
    /** True while the provider counts as down. The request that gets a false during an outage is the trial. */
    isOpen(): boolean {
      if (failures < FAILURES_TO_OPEN) return false;
      if (now() < retryAt) return true;
      retryAt = now() + RETRY_MS;
      return false;
    },
    succeeded(): void {
      failures = 0;
    },
    failed(): void {
      failures++;
      retryAt = now() + RETRY_MS;
    },
  };
}
