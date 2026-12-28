import { lt } from "drizzle-orm";
import { getDb } from "./db";
import { session } from "./schema";

/** Better Auth ignores expired sessions but keeps them, and each one holds an IP address. */
export async function deleteExpiredSessions(): Promise<void> {
  await getDb().delete(session).where(lt(session.expiresAt, new Date()));
}
