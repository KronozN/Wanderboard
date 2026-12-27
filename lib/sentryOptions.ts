import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

const withoutQuery = (url: string) => url.split(/[?#]/)[0];

/** A failed database query lists its values in the message: addresses, notes, whole trips. */
const withoutQueryValues = (message: string) =>
  message.replace(/\nparams: [\s\S]*/, "");

/** Keeps what the traveller typed or stored, and our provider keys, out of a report. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { url, method } = event.request ?? {};
  return {
    ...event,
    user: undefined,
    request: url ? { url: withoutQuery(url), method } : undefined,
    exception: {
      values: event.exception?.values?.map((exception) => ({
        ...exception,
        value: exception.value && withoutQueryValues(exception.value),
      })),
    },
  };
}

/** Addresses hold searches and coordinates. Console lines hold providers' answers, which can name our account. */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category === "console") return null;
  const data = { ...breadcrumb.data };
  for (const key of ["url", "from", "to"])
    if (typeof data[key] === "string") data[key] = withoutQuery(data[key]);
  return { ...breadcrumb, data };
}

/** Used in the browser and on the server. Without a DSN, Sentry stays off and nothing is sent. */
export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // Sentry collects all of these unless told not to.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
  },
  beforeSend: scrubEvent,
  beforeBreadcrumb: scrubBreadcrumb,
};
