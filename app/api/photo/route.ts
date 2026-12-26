import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/http";
import { placesProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/types";

const PHOTO_NAME = /^places\/[\w-]+\/photos\/[\w-]+$/;
/** One screen of places asks for a couple of dozen photos at once. */
const LIMIT = { perClient: 240, total: 1200 };

/** Resolves a photo reference to a short-lived image URL, so the API key stays on the server. */
export const GET = apiRoute(LIMIT, async (req) => {
  const name = req.nextUrl.searchParams.get("name") ?? "";
  if (!PHOTO_NAME.test(name)) throw new ProviderError("Invalid photo", 400);
  return NextResponse.redirect(await placesProvider.photoUrl(name), {
    status: 302,
    headers: { "Cache-Control": "private, max-age=1800" },
  });
});
