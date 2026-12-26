import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/http";
import { placesProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/types";

const PHOTO_NAME = /^places\/[\w-]+\/photos\/[\w-]+$/;

/** Resolves a photo reference to a short-lived image URL, so the API key stays on the server. */
export async function GET(req: NextRequest) {
  try {
    const name = req.nextUrl.searchParams.get("name") ?? "";
    if (!PHOTO_NAME.test(name)) throw new ProviderError("Invalid photo", 400);
    return NextResponse.redirect(await placesProvider.photoUrl(name), {
      status: 302,
      headers: { "Cache-Control": "private, max-age=1800" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
