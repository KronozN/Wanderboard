import { APIError } from "better-auth/api";
import { and, count, gt, sql } from "drizzle-orm";
import { getDb } from "./db";
import { verification } from "./schema";

/** Unused links one address may have at a time. Stops strangers from flooding somebody's inbox. */
const MAX_PENDING_LINKS = 3;

/** The address sits in a JSON text, as it was typed. Its quotes keep longer addresses from matching. */
const isFor = (email: string) =>
  sql`strpos(lower(${verification.value}), ${JSON.stringify(email.toLowerCase())}) > 0`;

/** Removes unused sign-in links: they hold the address, and opening one would create the account again. */
export async function deletePendingLinks(email: string): Promise<void> {
  await getDb().delete(verification).where(isFor(email));
}

/** Refuses a new sign-in link while enough unused ones are in the inbox. Better Auth's other secrets have no address. */
export async function limitPendingLinks({ value }: { value: string }) {
  const { email } = parseObject(value);
  if (typeof email !== "string") return;
  const [{ pending }] = await getDb()
    .select({ pending: count() })
    .from(verification)
    .where(and(isFor(email), gt(verification.expiresAt, new Date())));
  if (pending >= MAX_PENDING_LINKS)
    throw new APIError("TOO_MANY_REQUESTS", {
      message:
        "We've already sent a few links to this address. Use the newest one, or try again in 10 minutes.",
    });
}

function parseObject(text: string): Record<string, unknown> {
  try {
    return Object(JSON.parse(text));
  } catch {
    return {};
  }
}
