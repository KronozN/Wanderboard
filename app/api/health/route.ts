import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/http";
import { accountsAvailable } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";

const LIMIT = { perClient: 30, total: 300 };

/** For an uptime monitor. Fails when accounts are set up and their database doesn't answer. */
export const GET = apiRoute(LIMIT, async () => {
  if (accountsAvailable()) await getDb().execute(sql`select 1`);
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
});
