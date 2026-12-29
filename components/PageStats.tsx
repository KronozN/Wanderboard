"use client";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { withoutShareToken } from "@/lib/sharedTrip";

const withoutSecrets = <Event extends { url: string }>(event: Event) => ({
  ...event,
  url: withoutShareToken(event.url),
});

/** Page views and page speed. */
export default function PageStats() {
  return (
    <>
      <Analytics beforeSend={withoutSecrets} />
      <SpeedInsights beforeSend={withoutSecrets} />
    </>
  );
}
