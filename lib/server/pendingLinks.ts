import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { verification } from "./schema";

/** Removes unused sign-in links: they hold the address, and opening one would create the account again. */
export async function deletePendingLinks(email: string): Promise<void> {
  // The address sits in a JSON text, as it was typed. Its quotes keep longer addresses from matching.
  const quotedEmail = JSON.stringify(email.toLowerCase());
  await getDb()
    .delete(verification)
    .where(sql`strpos(lower(${verification.value}), ${quotedEmail}) > 0`);
}
