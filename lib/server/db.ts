import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { requiredEnv } from "./env";
import * as schema from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Small, because every server instance opens its own. Use the host's pooled connection string. */
const MAX_CONNECTIONS = 5;

let database: Database | undefined;

export function getDb(): Database {
  database ??= drizzle(
    new Pool({
      connectionString: requiredEnv("DATABASE_URL"),
      max: MAX_CONNECTIONS,
    }),
    { schema },
  );
  return database;
}
