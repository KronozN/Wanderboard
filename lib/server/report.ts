import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";

const SEND_TIMEOUT_MS = 2000;
const REPEAT_MS = 10 * 60 * 1000;

/** Vercel can pause the server as soon as it has answered, so this keeps it awake until the report is sent. */
const sendAfterResponse = () => after(() => Sentry.flush(SEND_TIMEOUT_MS));

/** Logs an error we didn't expect, and sends it to Sentry when that is set up. */
export function reportError(error: unknown): void {
  console.error(error);
  if (!Sentry.isEnabled()) return;
  Sentry.captureException(error);
  sendAfterResponse();
}

const lastSent = new Map<string, number>();

/**
 * Logs a provider's failure, and sends it to Sentry as one issue per provider and problem.
 * An outage fails every request, so each problem is sent at most once in ten minutes per server process.
 * `detail` can name our account, so it goes to the log only.
 */
export function reportProviderFailure(
  service: string,
  problem: string,
  detail = "",
): void {
  const message = `${service}: ${problem}`;
  console.error(message, detail);
  if (!Sentry.isEnabled()) return;

  const now = Date.now();
  if (now - (lastSent.get(message) ?? -Infinity) < REPEAT_MS) return;
  lastSent.set(message, now);
  Sentry.captureMessage(message, {
    level: "error",
    tags: { provider: service },
    fingerprint: [message],
  });
  sendAfterResponse();
}
