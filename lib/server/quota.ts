import { sql } from "drizzle-orm";
import { PublicError } from "../errors";
import { getDb } from "./db";
import { reportProviderFailure } from "./report";
import { providerUsage } from "./schema";

/** What billed services may be asked in a day (UTC), unless the setting says otherwise. Zero turns one off. */
const QUOTAS: Record<string, { setting: string; perDay: number }> = {
  "Google Places search": {
    setting: "GOOGLE_PLACES_SEARCH_DAILY_LIMIT",
    perDay: 200,
  },
  "Google Places details": {
    setting: "GOOGLE_PLACES_DETAILS_DAILY_LIMIT",
    perDay: 500,
  },
  "Google Places photos": {
    setting: "GOOGLE_PLACES_PHOTOS_DAILY_LIMIT",
    perDay: 800,
  },
  "Google Routes": { setting: "GOOGLE_ROUTES_DAILY_LIMIT", perDay: 400 },
};
/** Counting must not hold up travellers when the database is slow. */
const COUNT_TIMEOUT_MS = 2000;

function limitOf({ setting, perDay }: (typeof QUOTAS)[string]): number {
  const text = process.env[setting]?.trim();
  const limit = text ? Number(text) : NaN;
  return Number.isInteger(limit) && limit >= 0 ? limit : perDay;
}

/** Adds to the count that all server processes share, and returns the new total. */
async function addToSharedCount(
  service: string,
  day: string,
  count: number,
): Promise<number> {
  const adding = getDb()
    .insert(providerUsage)
    .values({ service, day, used: count })
    .onConflictDoUpdate({
      target: [providerUsage.service, providerUsage.day],
      set: { used: sql`${providerUsage.used} + ${count}` },
    })
    .returning({ used: providerUsage.used });
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("The database took too long")),
      COUNT_TIMEOUT_MS,
    );
  });
  try {
    const [{ used }] = await Promise.race([adding, late]);
    return used;
  } finally {
    clearTimeout(timer);
  }
}

interface Decision {
  isAllowed: boolean;
  /** Why the shared count couldn't be used. */
  problem?: string;
}

/** Hands out one service's requests. Those made together are counted together, in one query. */
function createCounter(service: string) {
  let day = "";
  let usedHere = 0;
  let isUsedUp = false;
  let isCounting = false;
  let waiting: ((decision: Decision) => void)[] = [];

  async function claim(
    count: number,
  ): Promise<{ granted: number; problem?: string }> {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) [day, usedHere, isUsedUp] = [today, 0, false];
    const limit = limitOf(QUOTAS[service]);
    if (isUsedUp || !limit) return { granted: 0 };

    let usedBefore = usedHere;
    let problem: string | undefined;
    if (process.env.DATABASE_URL) {
      try {
        usedBefore = (await addToSharedCount(service, today, count)) - count;
      } catch (error) {
        // Without the shared count, each process keeps to the limit on its own.
        problem = error instanceof Error ? error.message : String(error);
      }
    }
    const granted = Math.min(count, Math.max(0, limit - usedBefore));
    usedHere += granted;
    isUsedUp = granted < count;
    return { granted, problem };
  }

  async function handOut() {
    isCounting = true;
    await null; // lets requests made in the same moment join
    while (waiting.length) {
      const batch = waiting;
      waiting = [];
      const { granted, problem } = await claim(batch.length);
      batch.forEach((decide, i) => decide({ isAllowed: i < granted, problem }));
    }
    isCounting = false;
  }

  return () =>
    new Promise<Decision>((decide) => {
      waiting.push(decide);
      if (!isCounting) void handOut();
    });
}

const counters = new Map(
  Object.keys(QUOTAS).map((service) => [service, createCounter(service)]),
);

/** Counts one request to a billed service. Throws when today's are used up. */
export async function takeFromQuota(service: string): Promise<void> {
  const take = counters.get(service);
  if (!take) return;
  const { isAllowed, problem } = await take();
  if (problem)
    reportProviderFailure(
      "Daily limits",
      "not shared between servers",
      problem,
    );
  if (isAllowed) return;
  reportProviderFailure(service, "daily limit used up");
  throw new PublicError(
    `Today's limit for ${service} is used up. Try again tomorrow.`,
    503,
  );
}
