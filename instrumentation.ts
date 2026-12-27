import { captureRequestError } from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs")
    await import("./sentry.server.config");
}

/** Errors in pages. API routes catch their own and report them in lib/http.ts. */
export const onRequestError = captureRequestError;
