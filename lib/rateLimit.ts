export interface RateLimit {
  /** Requests one client may make in a window. */
  perClient: number;
  /** Requests everyone together may make in a window. Caps the bill if clients fake their addresses. */
  total: number;
}

const WINDOW_MS = 60 * 1000;

/**
 * Counts requests in fixed one-minute windows. Returns a check that gives the seconds to wait, or 0 when allowed.
 * Counts live in this server process: several instances each keep their own. Replace this file to share them.
 */
export function createRateLimiter(
  { perClient, total }: RateLimit,
  now: () => number = Date.now,
) {
  let windowStart = now();
  let used = 0;
  const usedBy = new Map<string, number>();

  return (client: string): number => {
    const time = now();
    if (time - windowStart >= WINDOW_MS) {
      windowStart = time;
      used = 0;
      usedBy.clear();
    }
    const usedByClient = usedBy.get(client) ?? 0;
    // Refused requests aren't counted, so one busy client can't use up everyone's share.
    if (usedByClient >= perClient || used >= total)
      return Math.ceil((windowStart + WINDOW_MS - time) / 1000);

    used++;
    usedBy.set(client, usedByClient + 1);
    return 0;
  };
}
