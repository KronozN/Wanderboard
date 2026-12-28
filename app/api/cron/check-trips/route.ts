import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { apiRoute } from "@/lib/http";
import { getDb } from "@/lib/server/db";
import { checkTrips } from "@/lib/server/tripCheck";

/** Seconds. The most Vercel allows on every plan. */
export const maxDuration = 300;

const LIMIT = { perClient: 10, total: 10 };

const digest = (text: string) => createHash("sha256").update(text).digest();

function isScheduler(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const sent = req.headers.get("authorization") ?? "";
  return !!secret && timingSafeEqual(digest(sent), digest(`Bearer ${secret}`));
}

const run = apiRoute(LIMIT, async () =>
  NextResponse.json(await checkTrips(getDb())),
);

/** Called once a day by the schedule in vercel.json. Strangers are turned away first, so they can't use up its limit. */
export const GET = async (req: NextRequest) =>
  isScheduler(req)
    ? run(req)
    : NextResponse.json({ error: "Not allowed" }, { status: 401 });
