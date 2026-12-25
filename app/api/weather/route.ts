import { NextRequest, NextResponse } from "next/server";
import { weatherProvider } from "@/lib/providers";
import { fail, num } from "@/lib/http";
export async function GET(req: NextRequest) {
  try { return NextResponse.json(await weatherProvider.forecast(num(req, "lat", -90, 90), num(req, "lng", -180, 180))); } catch (e) { return fail(e); }
}
