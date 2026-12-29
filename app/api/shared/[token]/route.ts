import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/http";
import { getDb } from "@/lib/server/db";
import { getSharedTrip } from "@/lib/server/tripShares";

const LIMIT = { perClient: 60, total: 600 };

interface Context {
  params: Promise<{ token: string }>;
}

/** Needs no account: having the link is enough. Never cached, so that turning the link off works at once. */
export const GET = apiRoute<Context>(LIMIT, async (_req, { params }) => {
  const { token } = await params;
  return NextResponse.json(await getSharedTrip(getDb(), token), {
    headers: { "Cache-Control": "private, no-store" },
  });
});
