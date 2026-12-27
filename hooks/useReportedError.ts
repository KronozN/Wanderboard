import { captureException } from "@sentry/nextjs";
import { useEffect } from "react";

/** Next adds a digest to errors from the server, which reports those itself. */
export type PageLoadError = Error & { digest?: string };

/** Reports an error that stopped a page from showing. */
export function useReportedError(error: PageLoadError): void {
  useEffect(() => {
    if (!error.digest) captureException(error);
  }, [error]);
}
