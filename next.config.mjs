import { withSentryConfig } from "@sentry/nextjs/config";

const authToken = process.env.SENTRY_AUTH_TOKEN;

// Other sites can't show Wanderboard inside theirs, take over its forms or links, or see full addresses.
// Scripts aren't restricted: Next's own inline ones would need every page to be rendered per request.
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken,
  // Source maps make browser errors readable. They go to Sentry and are never published.
  sourcemaps: { upload: Boolean(authToken) },
  silent: true,
  telemetry: false,
});
