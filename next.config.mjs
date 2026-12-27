import { withSentryConfig } from "@sentry/nextjs/config";

const authToken = process.env.SENTRY_AUTH_TOKEN;

/** @type {import('next').NextConfig} */
const nextConfig = { output: "standalone" };

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken,
  // Source maps make browser errors readable. They go to Sentry and are never published.
  sourcemaps: { upload: Boolean(authToken) },
  silent: true,
  telemetry: false,
});
