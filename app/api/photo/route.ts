import { NextRequest, NextResponse } from "next/server";
import { placesProvider } from "@/lib/providers";
import { fail } from "@/lib/http";
import { ProviderError } from "@/lib/providers/types";
// Resolves a photo reference to a short-lived image URL, so the API key stays on the server.
export async function GET(req: NextRequest) {
  try {
    const name = req.nextUrl.searchParams.get("name") ?? "";
    if (!/^places\/[\w-]+\/photos\/[\w-]+$/.test(name)) throw new ProviderError("Invalid photo", 400);
    return NextResponse.redirect(await placesProvider.photoUrl(name), { status: 302, headers: { "Cache-Control": "private, max-age=1800" } });
  } catch (e) { return fail(e); }
}
