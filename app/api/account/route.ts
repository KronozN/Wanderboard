import { NextResponse } from "next/server";
import { NO_ACCOUNT, type Account } from "@/lib/account";
import { apiRoute } from "@/lib/http";
import { accountsAvailable, getAuth, googleAvailable } from "@/lib/server/auth";

const LIMIT = { perClient: 120, total: 3000 };
const PRIVATE = { "Cache-Control": "private, no-store" };

/** Says whether accounts are set up, and who is signed in. */
export const GET = apiRoute(LIMIT, async (req) => {
  if (!accountsAvailable())
    return NextResponse.json(NO_ACCOUNT, { headers: PRIVATE });

  const { response: session, headers } = await getAuth().api.getSession({
    headers: req.headers,
    returnHeaders: true,
  });
  const account: Account = {
    available: true,
    google: googleAvailable(),
    alerts: !!process.env.CRON_SECRET,
    user: session && { email: session.user.email },
  };
  const response = NextResponse.json(account, { headers: PRIVATE });
  // Passes on the renewed cookie, so regular visitors stay signed in.
  for (const cookie of headers.getSetCookie())
    response.headers.append("Set-Cookie", cookie);
  return response;
});
