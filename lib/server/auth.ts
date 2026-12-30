import { betterAuth } from "better-auth";
import { isAPIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins/magic-link";
import { PublicError } from "../errors";
import { getDb } from "./db";
import { sendSignInEmail } from "./email";
import { requiredEnv } from "./env";
import { deleteExpiredSessions } from "./expiredSessions";
import {
  deletePendingLinks,
  deleteUnsentLink,
  hashLinkToken,
  limitPendingLinks,
} from "./pendingLinks";
import { reportError } from "./report";
import * as schema from "./schema";

const LINK_MINUTES = 10;
const REQUIRED_SETTINGS = [
  "DATABASE_URL",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "RESEND_API_KEY",
  "EMAIL_FROM",
];

export const accountsAvailable = () =>
  REQUIRED_SETTINGS.every((name) => process.env[name]);
export const googleAvailable = () => "google" in googleProvider();

function googleProvider() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { google: { clientId, clientSecret } } : {};
}

/** Better Auth's refusals, such as a stale session, and PublicErrors, which were reported where they happened. */
const isExpected = (error: unknown) =>
  isAPIError(error)
    ? error.status !== "INTERNAL_SERVER_ERROR"
    : error instanceof PublicError;

/** Google's identity token repeats the name and address, and is only needed during the sign-in itself. */
const withoutIdToken = async () => ({ data: { idToken: null } });

interface SignInLink {
  email: string;
  url: string;
  token: string;
}

async function emailLink({ email, url, token }: SignInLink): Promise<void> {
  try {
    await sendSignInEmail(email, url, LINK_MINUTES);
  } catch (error) {
    await deleteUnsentLink(token);
    throw error;
  }
}

const createAuth = () =>
  betterAuth({
    appName: "Wanderboard",
    baseURL: requiredEnv("BETTER_AUTH_URL"),
    secret: requiredEnv("BETTER_AUTH_SECRET"),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema,
      // So that deleting an account removes all of it or nothing.
      transaction: true,
    }),
    // In the database, so that every server instance shares the counts.
    rateLimit: { storage: "database" },
    account: { encryptOAuthTokens: true },
    databaseHooks: {
      account: {
        create: { before: withoutIdToken },
        update: { before: withoutIdToken },
      },
      session: { create: { after: deleteExpiredSessions } },
      verification: { create: { before: limitPendingLinks } },
    },
    onAPIError: {
      // Better Auth answers these itself, so apiRoute never sees them.
      onError: (error) => {
        if (!isExpected(error)) reportError(error);
      },
    },
    // Better Auth allows this only within a day of signing in. Trips and saved places go with the user.
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: ({ email }) => deletePendingLinks(email),
      },
    },
    socialProviders: googleProvider(),
    plugins: [
      magicLink({
        expiresIn: LINK_MINUTES * 60,
        storeToken: { type: "custom-hasher", hash: hashLinkToken },
        sendMagicLink: emailLink,
      }),
    ],
  });

let auth: ReturnType<typeof createAuth> | undefined;
export const getAuth = () => (auth ??= createAuth());

/** The signed-in user's id. Every route that touches account data starts here. */
export async function requireUserId(req: Request): Promise<string> {
  const session = await getAuth().api.getSession({ headers: req.headers });
  if (!session) throw new PublicError("Sign in first", 401);
  return session.user.id;
}
