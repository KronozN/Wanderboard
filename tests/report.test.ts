import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestJson } from "@/lib/providers/request";
import { reportError, reportProviderFailure } from "@/lib/server/report";
import { scrubBreadcrumb, scrubEvent } from "@/lib/sentryOptions";

vi.mock("@sentry/nextjs", () => ({
  isEnabled: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  flush: vi.fn(),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));

const log = vi.spyOn(console, "error");
beforeEach(() => {
  vi.clearAllMocks();
  log.mockImplementation(() => {});
  vi.mocked(Sentry.isEnabled).mockReturnValue(true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const sentMessages = () =>
  vi.mocked(Sentry.captureMessage).mock.calls.map(([message]) => message);

describe("reporting", () => {
  it("logs, sends, and keeps the server awake until it is sent", () => {
    const error = new Error("broken");
    reportError(error);
    expect(log).toHaveBeenCalledWith(error);
    expect(Sentry.captureException).toHaveBeenCalledWith(error);
    expect(after).toHaveBeenCalledOnce();
  });
  it("only logs when Sentry isn't set up", () => {
    vi.mocked(Sentry.isEnabled).mockReturnValue(false);
    reportError(new Error("broken"));
    reportProviderFailure("Off", "timed out");
    expect(log).toHaveBeenCalledTimes(2);
    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });
  it("sends an outage once in ten minutes, but logs every failure", () => {
    vi.useFakeTimers();
    const fail = (problem: string) => reportProviderFailure("Slow", problem);
    fail("timed out");
    fail("timed out");
    fail("unreachable");
    expect(sentMessages()).toEqual(["Slow: timed out", "Slow: unreachable"]);
    vi.advanceTimersByTime(10 * 60 * 1000);
    fail("timed out");
    expect(sentMessages()).toHaveLength(3);
    expect(log).toHaveBeenCalledTimes(4);
  });
});

describe("provider failures", () => {
  const respond = (answer: () => Promise<Response>) =>
    vi.stubGlobal("fetch", vi.fn(answer));

  it.each([
    [
      "status 403",
      async () => new Response("secret project 42", { status: 403 }),
    ],
    [
      "timed out",
      () => Promise.reject(new DOMException("late", "TimeoutError")),
    ],
    ["unreachable", () => Promise.reject(new TypeError("fetch failed"))],
    ["unreadable response", async () => new Response("<html>")],
  ])(
    "reports %s, without the key or the provider's text",
    async (problem, answer) => {
      respond(answer);
      const service = `Test ${problem}`;
      await expect(
        requestJson(service, "https://example.test/?apikey=secret"),
      ).rejects.toThrow(service);
      expect(sentMessages()).toEqual([`${service}: ${problem}`]);
      expect(
        JSON.stringify(vi.mocked(Sentry.captureMessage).mock.calls),
      ).not.toContain("secret");
    },
  );
  it("doesn't report a place that no longer exists", async () => {
    respond(async () => new Response("{}", { status: 404 }));
    await expect(requestJson("Gone", "https://example.test")).rejects.toThrow();
    expect(sentMessages()).toEqual([]);
  });
});

describe("what leaves the app", () => {
  it("drops identity, headers, bodies, query strings and database values", () => {
    const event = scrubEvent({
      type: undefined,
      user: { email: "ana@example.test", ip_address: "1.1.1.1" },
      request: {
        url: "https://app.test/api/geocode?q=ana-home",
        method: "GET",
        query_string: "q=ana-home",
        headers: { cookie: "ana-session" },
        cookies: { session: "ana-session" },
        data: "ana-notes",
      },
      exception: {
        values: [
          {
            type: "Error",
            value:
              'Failed query: select 1 from "user"\nparams: ana@example.test,\nana-notes',
          },
        ],
      },
    });
    expect(JSON.stringify(event)).not.toMatch(/ana|1\.1\.1\.1/);
    expect(event.request).toEqual({
      url: "https://app.test/api/geocode",
      method: "GET",
    });
    expect(event.exception?.values?.[0].value).toBe(
      'Failed query: select 1 from "user"',
    );
  });
  it("cleans the trail of earlier steps", () => {
    expect(
      scrubBreadcrumb({ category: "fetch", data: { url: "/api/x?q=1" } })?.data,
    ).toEqual({ url: "/api/x" });
    expect(
      scrubBreadcrumb({
        category: "navigation",
        data: { from: "/a?b=1", to: "/c#d" },
      })?.data,
    ).toEqual({ from: "/a", to: "/c" });
    expect(scrubBreadcrumb({ category: "console", message: "x" })).toBeNull();
  });
  it("leaves out the secret of a shared trip", () => {
    const event = scrubEvent({
      type: undefined,
      transaction: "/shared/s3cret",
      request: { url: "https://app.test/shared/s3cret" },
    });
    const breadcrumb = scrubBreadcrumb({
      category: "fetch",
      data: { url: "/api/shared/s3cret", from: "/shared/s3cret#x" },
    });
    expect(JSON.stringify([event, breadcrumb])).not.toContain("s3cret");
    expect(event.request?.url).toBe("https://app.test/shared/[token]");
  });
});
