import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { requiredEnv } from "./env";
import * as schema from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Small, because every server instance opens its own. Use the host's pooled connection string. */
const MAX_CONNECTIONS = 5;

function createPool(): Pool {
  const pool = new Pool({
    connectionString: requiredEnv("DATABASE_URL"),
    max: MAX_CONNECTIONS,
  });
  // Hosts such as Neon close idle connections when they sleep. The pool opens a new one when it is needed, but without
  // a listener Node would end the whole process. A real outage still fails the next query.
  pool.on("error", () => {});
  return pool;
}

let database: Database | undefined;

export function getDb(): Database {
  database ??= drizzle(createPool(), { schema });
  return database;
}
